// Keep the original bundled lake, camera and particle simulation. Only the
// renderer runs off the UI thread. The page owns audio, input and the clock.
(() => {
  "use strict";
  // Both opening documents share one version-pinned renderer. Start its
  // download beside the HTML and give the sign-in controls a hard deadline.
  // A late script writes to its own tag only. Never remount a live form.
  const hostScript = document.currentScript;
  const integrity = hostScript?.getAttribute("data-lake");
  let factory = null, waiting = null, timer, pending = false;
  // Read only local presentation flags. Login runs outside the desktop
  // runtime. Keep the profile, quality and sound choice intact.
  let saving = false, limited = false;
  try {
    const options = JSON.parse(localStorage.getItem("warmth.fluid.v1") || "{}");
    saving = options?.saveData === true;
    limited = options?.mode === "eco" || options?.lowMemory === true ||
      options?.motion === false || localStorage.getItem("warmth.lowpower") === "1";
  } catch {}
  saving ||= !!navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || "");
  function needsGraphics() {
    const query = new URLSearchParams(location.search);
    if (query.has("t") || query.has("cb")) return true;
    let prefs;
    try { prefs = JSON.parse(localStorage.getItem("warmth.intro.settings")); } catch {}
    // The alternate themes use geometry for their title cards as well.
    const theme = query.get("theme") || prefs?.theme;
    if (["vapor","christmas","gothic","valentine","auto"].includes(theme)) return true;
    const calm = prefs?.reduce ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    return !!window.WebGL2RenderingContext && !calm && !limited && !saving;
  }
  if (integrity) {
    const root = document.documentElement;
    if (saving) {
      root.dataset.openingData = "limited";
      // Explicit data saver keeps the site's system font stacks. No
      // worker, CSS or canvas lookup should fetch optional typefaces.
      try { document.getElementById("opening-fonts")?.remove(); } catch {}
    }
    const script = document.createElement("script");
    function finish(loaded) {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      if (loaded && typeof script.warmthScene === "function") factory = script.warmthScene;
      delete script.warmthScene;
      const start = waiting;
      waiting = null;
      if (start) start();
    }
    window.WarmthOpenScene = enter => {
      delete window.WarmthOpenScene;
      const start = () => {
        let renderer;
        if (factory) {
          try { renderer = factory(); } catch { factory = null; }
        }
        root.dataset.scene = renderer ? "ready" : "static";
        enter(renderer);
      };
      if (!pending) return start();
      // DOMContentLoaded can fire first. Keep the tap queue alive through
      // both the shared scene and the selected theme's own module.
      root.dataset.openingLoading = "true";
      let done;
      const gate = window.__ywOpeningReady = new Promise(resolve => { done = resolve; });
      waiting = () => {
        delete root.dataset.openingLoading;
        try { start(); }
        finally { done(window.__ywOpeningReady === gate ? undefined : window.__ywOpeningReady); }
      };
      timer = setTimeout(() => finish(false), 2500);
    };
    const useScene = /^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity) && needsGraphics();
    if (useScene) {
      pending = true;
      script.async = true;
      script.integrity = integrity;
      script.referrerPolicy = "no-referrer";
      script.onload = () => finish(true);
      script.onerror = () => finish(false);
      try {
        script.src = new URL("abyss-scene.js", hostScript.src).href;
        document.head.append(script);
      } catch { finish(false); }
    }
  }
  function sceneThread(create) {
    let lake;
    const canvas = () => new OffscreenCanvas(1, 1);
    self.document = { createElement: canvas, createElementNS: canvas, fonts: self.fonts };
    self.window = { devicePixelRatio: 1 };
    self.onmessage = async ({data}) => {
      try {
        if (data.canvas) {
          for (const [name, source, weight] of data.fonts) {
            try { self.fonts.add(new FontFace(name, source, {weight})); } catch {}
          }
          self.window.devicePixelRatio = data.dpr;
          if (data.options.auto) {
            const gl = data.canvas.getContext("webgl2", {alpha:false, antialias:false, powerPreference:"high-performance"});
            const info = gl?.getExtension("WEBGL_debug_renderer_info");
            if (gl && /swiftshader|llvmpipe|software|softpipe|basic render/i.test(
                gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) data.options.quality = "lite";
          }
          data.canvas.addEventListener("webglcontextlost", () => self.postMessage({lost:true}), {once:true});
          lake = create(data.canvas, data.options);
          lake.resize(data.width, data.height);
          await lake.warmup();
          self.postMessage({ready: true});
          return;
        }
        for (const [op, args] of data.commands) {
          if (op === "resize") self.window.devicePixelRatio = data.dpr;
          if (op === "fastForward") lake.fastForward(args[0], t => t);
          else if (op === "impact") {
            // All three operations must use the same rendered camera.
            const [x, y, time, enter] = args, point = lake.lakePoint(x, y);
            lake.addRipple(point.x, point.z, time, 1.6);
            lake.water.drop(point.x, point.z, 1.1, 4.5);
            if (enter) lake.startPassage(point.x, point.z);
          } else lake[op](...args);
        }
        lake.pointer(...data.pointer);
        lake.update(...data.frame);
        lake.render();
        self.postMessage({emblem: lake.emblemScreen(), butterfly: lake.butterflyScreen()});
      } catch (e) {
        self.postMessage({failed: true, message: String(e.message).slice(0, 140)});
      }
    };
  }

  // In the two opening documents this runs immediately after the font
  // declarations, before the first text node. The page and its two graphics
  // workers have independent FontFaceSets. Send them the same WOFF2 bytes,
  // even on the first uncached visit without a service worker.
  const shared = [];
  const lakeFace = (name, weight) =>
    name === "WarmthSerif" ? weight === "300" :
    /^(WarmthLatin|WarmthSans)$/.test(name) && weight === "400";
  function prepareFonts() {
    const sheet = document.getElementById("opening-fonts")?.sheet;
    if (!sheet || !window.Worker || !window.OffscreenCanvas || !window.WebGL2RenderingContext ||
        !HTMLCanvasElement.prototype.transferControlToOffscreen ||
        !window.FontFace || !document.fonts?.add || !window.AbortController ||
        !window.fetch || location.protocol === "file:") return;
    const start = [];
    const cancel = new AbortController();
    async function loadFace(name, url, weight) {
      const res = await fetch(url, {signal:cancel.signal, credentials:"omit", redirect:"error", referrerPolicy:"no-referrer"});
      if (!res.ok) return;
      const data = await res.arrayBuffer();
      if (!data.byteLength || data.byteLength > 256 * 1024) return;
      const face = new FontFace(name, data, {weight, display:"swap"});
      await face.load();
      document.fonts.add(face);
      shared.push([name, data, weight]);
    }
    for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
      const rule = sheet.cssRules[i];
      if (rule.type !== CSSRule.FONT_FACE_RULE || rule.style.fontStyle !== "normal") continue;
      const name = rule.style.fontFamily.replace(/["']/g, ""), weight = rule.style.fontWeight;
      if (!lakeFace(name,weight) && !(name === "WarmthSerif" && weight === "400") &&
          !(name === "WarmthLatin" && weight === "500")) continue;
      const match = /^url\(["']?([^"')]+\.woff2)/.exec(rule.style.getPropertyValue("src"));
      if (!match) continue;
      const url = new URL(match[1],document.baseURI);
      if (url.origin !== location.origin || !/\/os\/fonts\/[\w-]+\.woff2$/.test(url.pathname)) continue;
      sheet.deleteRule(i);
      start.push(loadFace(name,url,weight).catch(()=>{}));
    }
    if (!start.length) return;
    // Never tie the welcome button, login or graphics to an unbounded fetch.
    const expiry = setTimeout(()=>cancel.abort(),6000);
    const hide = event => { if (!event.persisted) cancel.abort(); };
    window.addEventListener("pagehide",hide);
    const done = Promise.all(start).finally(()=>{
      clearTimeout(expiry);
      window.removeEventListener("pagehide",hide);
    });
    let limit;
    const soft = new Promise(resolve=>{limit=setTimeout(resolve,1500);});
    return Promise.race([done,soft]).finally(()=>clearTimeout(limit));
  }
  function brandFonts(all) {
    const out = shared.filter(([name,,weight])=>all || lakeFace(name,weight));
    for (const sheet of document.styleSheets) {
      if (sheet.href) continue;
      for (const rule of sheet.cssRules) {
        if (rule.type !== CSSRule.FONT_FACE_RULE) continue;
        const {fontFamily, fontWeight, fontStyle} = rule.style;
        const name = fontFamily.replace(/["']/g, "");
        if (fontStyle !== "italic" && ((all && /^Warmth(Latin|Serif|Sans)$/.test(name)) || lakeFace(name,fontWeight))) {
          // Classic embedded documents and browsers without shared loading.
          const src = rule.style.getPropertyValue("src").replace(/^url\(["']?([^"')]+\.woff2)["']?\)/,
            (_, path) => 'url("' + new URL(path, document.baseURI).href + '")');
          out.push([name, src, fontWeight]);
        }
      }
    }
    return out;
  }

  // Static entry keeps the CSS faces and lets the browser request just
  // the weights visible on screen. No speculative worker font traffic.
  try { if (!integrity || pending && !saving) brandFonts.ready = prepareFonts(); } catch { /* CSS and system fonts remain available. */ }
  window.WarmthSceneFonts = brandFonts;
  // OffscreenCanvas may work for 2D but fail for both 3D workers. Avoid
  // compiling two large scenes on the UI thread at once. The lake's gate
  // frame is black. Wait for the title to leave before restoring the lake.
  async function waitForTitle() {
    const app = document.getElementById("app"), root = document.documentElement;
    const atGate = () => app?.dataset.state === "gate";
    const visible = () => root.classList.contains("cb-on");
    if (!app) return;
    // The title installs its preparation promise at DOMContentLoaded.
    if (document.readyState === "loading")
      await new Promise(done => document.addEventListener("DOMContentLoaded", done, {once:true}));
    const preparing = window.__ywCrystalFront;
    if (!visible() && !(atGate() && preparing)) return;
    // Slow title compilation is not a failure. Let the title's own worker
    // deadline decide. Skip and navigation must still release the lake
    // even if the original preparation was cancelled and never settles.
    await new Promise(done => {
      let title = !!preparing, ended = false;
      const observer = new MutationObserver(check);
      function check() {
        if (ended || (atGate() && title) || visible()) return;
        ended = true;
        observer.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(done));
      }
      observer.observe(root, {attributes:true, attributeFilter:["class"]});
      observer.observe(app, {attributes:true, attributeFilter:["data-state"]});
      if (preparing) preparing.catch(() => false).then(ok => { title = !!ok; check(); });
      check();
    });
  }

  window.WarmthLake = function (canvas, options, fallback) {
    if (!window.Worker || !window.OffscreenCanvas || !canvas.transferControlToOffscreen ||
        !window.WebGL2RenderingContext || !window.FontFace) return null;
    // Only the isolated renderer function supplied by the integrity-checked
    // tag crosses the worker boundary. The form, QR and audio code stay out.
    let program;
    if (factory) {
      program = ["(", sceneThread.toString(), ")((", Function.prototype.toString.call(factory), ")().v9);"];
    } else {
      // An older cached HTML document still embeds the scene.
      const source = document.currentScript?.textContent || "";
      const end = source.indexOf("/* warmth:lake-end */");
      if (integrity || end < 0 || !source.slice(0, end).includes("function v9(")) return null;
      program = [source.slice(0, end), "\n(", sceneThread.toString(), ")(v9);})();"];
    }
    let worker, url, offscreen;
    try {
      const blob = new Blob(program, {type: "text/javascript"});
      url = URL.createObjectURL(blob);
      worker = new Worker(url, {name: "WarmthLake"});
      offscreen = canvas.transferControlToOffscreen();
    } catch {
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      return null;
    }

    let resolve, stopped = false, ready = false, busy = false, painted = 0;
    const paused = () => document.hidden || window.__ywGLHold ||
      document.documentElement.classList.contains("wos-covered");
    let black = false, frame, pointer = [0, 0], commands = [], emblem = {x: 0, y: 0, bottom: 0}, butterfly = {behind: true};
    const warm = new Promise(done => { resolve = done; });
    let timer;
    function stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      window.removeEventListener("pagehide", hide);
    }
    function hide(e) { if (!e.persisted) stop(); }
    window.addEventListener("pagehide", hide);
    function fail(reason) {
      if (stopped) return;
      console.warn("[WarmthLake]", reason);
      stop();
      const replacement = canvas.cloneNode(false);
      canvas.replaceWith(replacement);
      resolve(waitForTitle().then(() => fallback(replacement)));
    }
    function submit() {
      if (busy || !ready || !frame || stopped || paused()) return;
      // At the gate the final pass multiplies the entire scene by zero.
      // Keep the first black frame, then sleep until a resize or transition.
      const blank = frame[3]?.fade === 0;
      if (blank && black && !commands.length) { frame = null; return; }
      black = blank;
      busy = true;
      try { worker.postMessage({frame, pointer, commands, dpr: devicePixelRatio}); }
      catch (error) { fail(error.message); }
      commands = [];
      frame = null;
    }
    worker.onerror = e => { e.preventDefault(); fail(e.message); };
    worker.onmessage = ({data}) => {
      if (stopped) return;
      if (data.lost) {
        // The desktop owns the retry budget for a background scene. A
        // standalone opening can still use the regular in-page fallback.
        const lost = new Event("warmth:lake-lost", {bubbles:true, cancelable:true});
        if (canvas.dispatchEvent(lost)) fail("WebGL context lost");
        else stop();
        return;
      }
      if (data.failed) { fail(data.message); return; }
      if (data.ready) {
        ready = true;
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        resolve();
      } else {
        busy = false;
        emblem = data.emblem;
        butterfly = data.butterfly;
        // OffscreenCanvas never calls HTMLCanvasElement.getContext on the
        // page. Count completed, visible draws, not the worker's warmup.
        if (!black && painted < 3 && !paused() && ++painted === 3)
          canvas.dispatchEvent(new Event("warmth:lake-painted", {bubbles:true}));
      }
      submit();
    };
    // Only one frame can be in flight. Replace stale samples instead of
    // queueing a growing history of pointer positions and catch-up frames.
    function send(op, args) {
      if (stopped) return;
      if (["beat", "touch"].includes(op) && commands.length >= 24) return;
      if (["resize", "setQuality", "setWaterPreset"].includes(op)) commands = commands.filter(c => c[0] !== op);
      commands.push([op, args]);
    }
    const proxy = {
      threaded: true, warmup: () => warm, render: submit,
      pointer(x, y) { pointer = [x, y]; },
      update(...args) { frame = args; },
      fastForward(time) { send("fastForward", [time]); },
      emblemScreen: () => emblem, butterflyScreen: () => butterfly,
    };
    for (const op of ["resize", "setQuality", "enableSim", "setWaterPreset", "beat", "resetSim",
      "touch", "impact", "endPassage"]) proxy[op] = (...args) => send(op, args);
    Promise.resolve(brandFonts.ready).then(() => {
      if (stopped) return;
      // Background tabs may not have painted yet. Time the actual worker
      // warmup, never time spent waiting for a visible document.
      timer = setTimeout(() => fail("warmup timeout"), 24000);
      worker.postMessage({canvas: offscreen, dpr: devicePixelRatio, options, fonts: brandFonts(),
        width: innerWidth, height: innerHeight}, [offscreen]);
    }).catch(e => fail(e.message));
    return proxy;
  };
})();

// The login page and OS opening share one sheet. Only hold background
// controls inert while it is active. Reversing a transition cancels all
// pending work, including delayed scrolling from a deep link.
window.WarmthSceneSheet = function (panel, dismiss) {
  const close = panel.querySelector('#setClose');
  const header = panel.querySelector('.sheet-head');
  const card = panel.querySelector('.sheet-card');
  const compact = matchMedia('(max-width: 600px)');
  const calm = () => document.documentElement.classList.contains('calm') ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active = false, origin, background = [], frame, hide, jump, drag, paint;
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(hide);
    clearTimeout(jump);
    resetDrag();
  }
  // Only subscribe while the panel is open. A rotation, interrupted
  // pointer or background switch must never leave a partial transform.
  function cancelDrag() { if (drag) resetDrag(); }
  function watchDrag(start) {
    const method = start ? 'addEventListener' : 'removeEventListener';
    for (const event of ['blur','resize','pagehide']) window[method](event,cancelDrag);
    document[method]('visibilitychange',cancelDrag);
  }
  function resetDrag() {
    cancelAnimationFrame(paint);
    paint = 0;
    const pointer = drag?.id;
    drag = null;
    if (pointer != null && header.hasPointerCapture(pointer)) header.releasePointerCapture(pointer);
    card.style.removeProperty('transition');
    card.style.removeProperty('transform');
  }
  function key(e) {
    if (e.key !== 'Tab' || e.defaultPrevented) return;
    const items = Array.from(panel.querySelectorAll('button, input, a[href], select, textarea, [tabindex]'))
      .filter(el => el.tabIndex >= 0 && !el.disabled && !el.closest('[inert]') &&
        el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    const first = items[0] || close, last = items[items.length - 1] || close;
    if (panel.contains(document.activeElement) && document.activeElement !== (e.shiftKey ? first : last)) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
  // The header alone handles a downward drag. The content always retains
  // native scrolling, text selection and pinch zoom.
  header.addEventListener('pointerdown', e => {
    if (drag || !active || !compact.matches || !e.isPrimary || e.button !== 0 ||
        e.target.closest('button, a, input') || !header.setPointerCapture) return;
    try { header.setPointerCapture(e.pointerId); } catch { return; }
    // The non-interactive grab area must not move keyboard focus to
    // the document. Leave touch zoom and native panning to the browser.
    if (e.pointerType !== 'touch' && e.cancelable) e.preventDefault();
    // Mobile sheets are bottom aligned. Sample the visible displacement
    // once before stopping a running return animation. No layout reads
    // are needed in the move handler or its animation frame.
    const rect = card.getBoundingClientRect();
    const start = Math.max(0, rect.bottom - panel.getBoundingClientRect().bottom);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, last:e.clientY,
      time:e.timeStamp, speed:0, distance:0, start, height:rect.height};
    if (start) {
      card.style.transition = 'none';
      card.style.transform = 'translate3d(0,' + start + 'px,0)';
    }
  });
  header.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dy = e.clientY - drag.y;
    if (!drag.locked) {
      if (Math.max(Math.abs(e.clientX - drag.x), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) <= Math.abs(e.clientX - drag.x) || (dy < 0 && !drag.start)) return resetDrag();
      drag.locked = true;
      card.style.transition = 'none';
    }
    const elapsed = e.timeStamp - drag.time;
    if (elapsed > 0) drag.speed = (e.clientY - drag.last) / elapsed;
    drag.time = e.timeStamp;
    drag.last = e.clientY;
    // Only fresh, downward movement counts toward dismissal. A small
    // adjustment while taking over a returning sheet cannot close it.
    drag.distance = dy;
    if (!paint) paint = requestAnimationFrame(() => {
      paint = 0;
      if (drag) card.style.transform = 'translate3d(0,' + Math.max(0,drag.start+drag.distance) + 'px,0)';
    });
  });
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    const fast = drag.speed > .55 && e.timeStamp - drag.time < 90;
    const commit = e.type === 'pointerup' && drag.locked &&
      (drag.distance > Math.min(135, drag.height * .28) || fast && drag.distance > 38);
    resetDrag();
    if (commit) dismiss();
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) header.addEventListener(name, release);
  return {
    open(selector) {
      stop();
      if (!active) {
        origin = document.activeElement;
        background = Array.from(panel.parentElement.children)
          .filter(el => el !== panel && el.id !== 'toast' && !el.inert && el.matches('section, button, #hud, #touch'));
        for (const el of background) el.inert = true;
        active = true;
        document.addEventListener('keydown', key);
        watchDrag(true);
      }
      panel.hidden = panel.inert = false;
      frame = requestAnimationFrame(() => {
        panel.classList.add('open');
        close.focus({preventScroll:true});
      });
      if (selector) jump = setTimeout(() => panel.querySelector(selector)?.scrollIntoView({
        behavior:calm() ? 'instant' : 'smooth', block:'start'
      }), calm() ? 0 : 280);
    },
    close() {
      if (!active) return false;
      active = false;
      stop();
      panel.classList.remove('open');
      panel.inert = true;
      hide = setTimeout(() => { panel.hidden = true; }, calm() ? 0 : 280);
      document.removeEventListener('keydown', key);
      watchDrag(false);
      for (const el of background) el.inert = false;
      background = [];
      if (origin?.isConnected) origin.focus?.({preventScroll:true});
      origin = null;
      return true;
    }
  };
};
