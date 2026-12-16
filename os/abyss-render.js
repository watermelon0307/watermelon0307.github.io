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

  function brandFonts(all) {
    const out = [];
    for (const sheet of document.styleSheets) {
      if (sheet.href) continue;
      for (const rule of sheet.cssRules) {
        if (rule.type !== CSSRule.FONT_FACE_RULE) continue;
        const {fontFamily, fontWeight, fontStyle} = rule.style;
        const name = fontFamily.replace(/["']/g, "");
        if (fontStyle !== "italic" && ((all && /^Warmth(Latin|Serif|Sans)$/.test(name)) || name === "WarmthSerif" && fontWeight === "300" ||
            /^(WarmthLatin|WarmthSans)$/.test(name) && fontWeight === "400")) {
          out.push([name, rule.style.getPropertyValue("src"), fontWeight]);
        }
      }
    }
    return out;
  }

  window.WarmthSceneFonts = brandFonts;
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
    const timer = setTimeout(() => fail("warmup timeout"), 24000);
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
      resolve(fallback(replacement));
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
    try {
      worker.postMessage({canvas: offscreen, dpr: devicePixelRatio, options, fonts: brandFonts(),
        width: innerWidth, height: innerHeight}, [offscreen]);
    } catch (e) { queueMicrotask(() => fail(e.message)); }
    return proxy;
  };
})();
