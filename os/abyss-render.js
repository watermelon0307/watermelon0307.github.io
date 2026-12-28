// Keep the original bundled lake, camera and particle simulation. Only the
// renderer runs off the UI thread. The page owns audio, input and the clock.
(() => {
  "use strict";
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

  try { brandFonts.ready = prepareFonts(); } catch { /* CSS and system fonts remain available. */ }
  window.WarmthSceneFonts = brandFonts;
  // OffscreenCanvas may work for 2D but fail for both 3D workers. Avoid
  // compiling two large scenes on the UI thread at once. The lake's gate
  // frame is black. Wait for the title to leave before restoring the lake.
  async function waitForTitle() {
    const app = document.getElementById("app"), root = document.documentElement;
    const atGate = () => app?.dataset.state === "gate";
    const visible = () => root.classList.contains("cb-on");
    const preparing = window.__ywCrystalFront;
    let ready = false;
    if (atGate() && preparing) {
      let limit;
      ready = await Promise.race([preparing, new Promise(done => {
        limit = setTimeout(done, 1600, false);
      })]).catch(() => false);
      clearTimeout(limit);
    }
    if (!app || (!ready && !visible())) return;
    // A quiet tap can arrive before either worker has reported failure.
    await new Promise(done => {
      const observer = new MutationObserver(check);
      function check() {
        if (atGate() || visible()) return;
        observer.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }
      observer.observe(root, {attributes:true, attributeFilter:["class"]});
      observer.observe(app, {attributes:true, attributeFilter:["data-state"]});
      check();
    });
  }

  window.WarmthLake = function (canvas, options, fallback) {
    if (!window.Worker || !window.OffscreenCanvas || !canvas.transferControlToOffscreen ||
        !window.WebGL2RenderingContext || !document.currentScript || !window.FontFace) return null;
    // Both entry pages embed the same self-contained scene. Use only the
    // trusted script currently executing, never markup or user configuration.
    const source = document.currentScript.textContent;
    const end = source.indexOf("/* warmth:lake-end */");
    if (end < 0 || !source.slice(0, end).includes("function v9(")) return null;
    let worker, url, offscreen;
    try {
      const program = new Blob([source.slice(0, end), "\n(", sceneThread.toString(), ")(v9);})();"], {type: "text/javascript"});
      url = URL.createObjectURL(program);
      worker = new Worker(url, {name: "WarmthLake"});
      offscreen = canvas.transferControlToOffscreen();
    } catch {
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      return null;
    }

    let resolve, stopped = false, ready = false, busy = false;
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
      if (busy || !ready || !frame || stopped || document.hidden || window.__ywGLHold) return;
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
