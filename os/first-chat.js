/* FirstChat is a local DC room. There is deliberately no conversation id,
 * request dispatcher, transcript store, model, wallet or reward action here. */
(function () {
  'use strict';
  const KEY = 'warmth.local.first-chat';
  const room = id => document.getElementById(id);
  const newRun = () => Math.random().toString(36).slice(2, 12);
  function reduced() {
    try {
      return matchMedia('(prefers-reduced-motion: reduce)').matches ||
        window.top.WarmthFluid?.policy.motion === false || window.top.YWCores?.prefs().reduce === true;
    } catch { return true; }
  }
  function sound(kind) {
    if (document.hidden) return;
    try { window.top.YWCores?.chatCue?.(kind); } catch { /* sound is optional */ }
  }

  // Use the same external text store as a normal streaming bubble. Tick
  // the DC room only on phase changes, never on individual characters.
  function textStore() {
    const listeners = new Set();
    let value = { text: '' };
    return {
      read: () => value,
      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      write(text) {
        if (value.text === text) return;
        value = { text };
        listeners.forEach(fn => fn());
      }
    };
  }

  window.firstChat = function firstChat(view, theme) {
    const script = JSON.parse(room('lesson-script').textContent);
    const ids = script.ids, length = ids.length;
    const store = textStore();
    const lang = () => window.WarmthI18n?.lang() || 'zh-Hant';
    let locale = lang(), ui = script.locales[locale] || script.locales['zh-Hant'];
    let done = 0, attempt = newRun(), stage = 'idle', notice = false, tick = 0;
    let timer = 0, frame = 0, pinFrame = 0, dead = false, exiting = false;
    let bubble = null, lastHeight = 0, offPrefs, offOwner, offMotion;
    let pin = true, from = null, move = null, exampleRun = false;
    let announcement = '', protect = 0, focused = false, synced = false;
    let replayBase;
    const redraw = () => { if (!dead) view.setState({ tick: ++tick }); };
    const busy = () => stage === 'typing' || stage === 'writing';
    const fresh = () => ({ version: script.version, attempt: newRun(), done: 0 });
    // null is an empty or malformed record. undefined means we can't safely
    // replace what's there (an I/O error or a script newer than this page).
    function read(snapshot) {
      let raw;
      try { raw = localStorage.getItem(KEY); }
      catch { return undefined; }
      if (snapshot) snapshot.raw = raw;
      try {
        const obj = JSON.parse(raw || 'null');
        if (obj && Number.isInteger(obj.version) && obj.version > script.version) return undefined;
        if (!obj || !Number.isInteger(obj.version) || obj.version < 0 ||
            typeof obj.attempt !== 'string' || !/^[a-z0-9]{1,12}$/.test(obj.attempt) ||
            !Number.isInteger(obj.done) || obj.done < 0) return null;
        // A newer client owns its own progress. Keep unknown layouts safe
        // on this device even if a cached copy of the room is opened.
        const previous = obj.version === script.version ? ids : script.previous?.[obj.version];
        if (!Array.isArray(previous)) return undefined;
        if (obj.done > previous.length ||
            (obj.done && obj.last !== previous[obj.done-1]) ||
            (obj.pending != null && typeof obj.pending !== 'boolean')) return null;
        if (obj.version === script.version) return obj;
        // Only the common prefix is safe to restore. An earlier pair of
        // steps may have traded places without moving the last completed ID.
        // The tap was persisted *before* the typing animation, so it counts.
        const through = Math.min(length, previous.length, obj.done + Number(obj.pending === true));
        let matched = 0;
        while (matched < through && ids[matched] === previous[matched]) ++matched;
        return { version: script.version, attempt: obj.attempt, done: matched };
      } catch {
        // An incomplete JSON record can be repaired locally.
        return null;
      }
    }
    // A send counts from the tap, even while its fixed answer is animating.
    // A different tab can already be one tap ahead of our completed count.
    const accepted = obj => Math.min(length, obj.done + Number(obj.pending === true));
    const progress = () => done + Number(busy());
    function adopt(obj) {
      attempt = obj.attempt;
      // The tap is the checkpoint. If the app was closed during the text
      // animation, reconstruct its full reply once from the bundled script.
      done = accepted(obj);
      nextDraft();
    }
    function save(skipped = false, reset = false) {
      if (dead || window.WOS?.isCurrentProfile?.() === false) return;
      const snapshot = {};
      const other = read(snapshot);
      // A replay can start while offline storage is full. Retry replacing
      // exactly the cursor that the user chose to restart. A later send,
      // restart or deletion in another tab wins even before its event arrives.
      if (reset) replayBase = other === undefined ? undefined : snapshot.raw;
      if (other === undefined) { notice = true; return; }
      const retry = replayBase !== undefined && snapshot.raw === replayBase;
      const conflict = other ? !synced || attempt !== other.attempt ||
        accepted(other) > progress() || other.done > done : synced || replayBase !== undefined;
      if (!reset && !retry && conflict) {
        if (!exiting) followRecord(other);
        return false;
      }
      const record = { version: script.version, attempt, done, last: ids[done-1] || '',
        pending: busy(), skipped };
      try {
        const encoded = JSON.stringify(record);
        if (snapshot.raw !== encoded) {
          localStorage.setItem(KEY, encoded);
          if (localStorage.getItem(KEY) !== encoded) { notice = true; return; }
        }
        synced = true;
        replayBase = undefined;
        notice = false;
      } catch { notice = true; }
    }
    function stopMotion() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pinFrame);
      move?.cancel();
      move = from = null;
      timer = frame = pinFrame = 0;
      view.__textStreams.clear();
    }
    function onStorage(e) {
      if (e.key === 'warmth.cores.v1') { preference(); return; }
      if (e.key === KEY || e.key === null) refreshProgress();
    }
    function refreshProgress() {
      if (dead || exiting || window.WOS?.isCurrentProfile?.() === false) return;
      const snapshot = {};
      const other = read(snapshot);
      if (other === undefined) {
        if (!notice) { notice = true; redraw(); }
        return;
      }
      if (!other && !synced && replayBase === undefined) return;
      if (snapshot.raw === replayBase) return;
      if (other && other.attempt === attempt && (other.done < done ||
          accepted(other) < progress() || (other.done === done && !!other.pending === busy()))) return;
      followRecord(other);
    }
    function followRecord(other) {
      const restarting = !other || other.attempt !== attempt;
      stopMotion();
      if (restarting) { cancelDemo(); exampleRun = false; protect = 0; pin = true; }
      adopt(other || fresh());
      synced = !!other;
      replayBase = undefined;
      notice = false;
      announcement = '';
      redraw();
    }
    function follow() {
      if (!pin || pinFrame || dead || document.hidden) return;
      pinFrame = requestAnimationFrame(() => {
        const list = room('msglist');
        pinFrame = 0;
        align(list);
      });
    }
    function scroll() {
      const list = room('msglist');
      if (!list) return;
      const width = list.clientWidth, height = list.clientHeight;
      if (!width || !height) return;
      const top = list.scrollTop;
      // On rotation WebKit can clamp scrollTop to a temporary end before
      // the lines wrap again. A smaller offset at a new width is not an
      // upward swipe. A reader who already left the bottom stays unpinned.
      const reflow = alignedWidth && width !== alignedWidth;
      if (reflow) {
        if (pin) follow();
      } else if (list.scrollHeight - top - height < 36) pin = true;
      else if (top < alignedAt - .5) pin = false;
      else if (pin) follow();
      alignedWidth = width;
      alignedAt = top;
    }
    let alignedAt = 0, alignedWidth = 0;
    function align(list) {
      if (!pin || dead || exiting || document.hidden || !list) return;
      alignedWidth = list.clientWidth;
      const end = list.scrollHeight - list.clientHeight;
      if (end - list.scrollTop > .5) list.scrollTop = end;
      alignedAt = list.scrollTop;
    }
    const nativeFit = window.CSS?.supports?.('field-sizing','content');
    function sizeInput(input) {
      if (!input) return;
      if (!input.readOnly) input.readOnly = true;
      if (input.inputMode !== 'none') input.inputMode = 'none';
      if (nativeFit) return;
      // The shared chat skin fixes the input height. Scripted text must
      // remain fully visible, including after an orientation change.
      input.style.setProperty('height', 'auto', 'important');
      input.style.setProperty('height', Math.max(40, input.scrollHeight) + 'px', 'important');
    }
    function resized() {
      if (dead || exiting) return;
      sizeInput(room('draft'));
      follow();
    }
    // A growing answer changes line count a handful of times. The text
    // store can render each character without measuring the layout per tick.
    // Home is outside our iframe. Its hit area scales with the shell
    // even though FirstChat uses a 1:1 canvas. Include its safe area
    // without reading layout in a gesture or text update.
    const homeBar = window.frameElement?.closest('.wos-win')?.querySelector('.wos-homebar');
    const size = window.ResizeObserver && new ResizeObserver(entries => {
      for (const change of entries) {
        if (change.target === homeBar) {
          const height = change.borderBoxSize?.[0]?.blockSize ?? homeBar.offsetHeight;
          document.documentElement.style.setProperty('--fc-bar', Math.ceil(height) + 'px');
        } else if (change.target === bubble) {
          const height = change.contentRect.height;
          if (height !== lastHeight) { lastHeight = height; follow(); }
        } else if (change.target === room('msglist')) follow();
      }
    });
    function painted() {
      if (dead || exiting) return;
      const input = room('draft');
      sizeInput(input);
      const list = room('msglist');
      if (!list) return;
      // Start counting from the first frame with the indicator, not from
      // the click. A slow storage write or a busy event can cost a frame.
      if (stage === 'typing' && !frame) {
        frame = requestAnimationFrame(() => {
          clearTimeout(timer);
          timer = setTimeout(writeAnswer, 300);
        });
      }
      const current = stage === 'writing' ? list.querySelector('.xp-bub[aria-hidden="true"]') : null;
      if (bubble !== current) {
        if (bubble) size?.unobserve(bubble);
        bubble = current;
        lastHeight = 0;
        if (bubble) size?.observe(bubble);
      }
      align(list);
      if (from) {
        const el = list.querySelector('[data-xmid="me-'+ids[done]+'"]');
        if (el?.animate && !reduced()) {
          const r = el.getBoundingClientRect();
          const dx = (from.left + from.width / 2 - r.left - r.width / 2);
          const dy = Math.min(180, from.top - r.top);
          move = el.animate([{ transform: 'translate('+dx+'px,'+dy+'px) scale(.9)', opacity: .35 },
            { transform: 'none', opacity: 1 }], { duration: window.WarmthMotion?.ms('page') ?? 255, easing: window.WarmthMotion?.easing() || 'cubic-bezier(.2,.82,.2,1)' });
        }
        from = null;
      }
      if (focused) {
        const button = document.querySelector(stage === 'complete' ? '.fc-start' : '.cr-send');
        button?.focus({ preventScroll: true });
        focused = false;
      }
    }
    // Show a revealed answer immediately. If a double tap can still land,
    // don't advertise a new preset until its first press can actually send.
    // This short wait is display-only. The completed turn is already saved.
    function nextDraft() {
      if (done === length) { stage = 'complete'; return; }
      const ms = protect - performance.now();
      if (ms <= 0) { stage = 'idle'; return; }
      stage = 'settling';
      timer = setTimeout(() => {
        if (dead || exiting || stage !== 'settling') return;
        nextDraft();
        if (stage === 'idle') redraw();
      }, Math.ceil(ms));
    }
    function finish(quiet = false) {
      if (!busy() || dead || exiting) return;
      focused = document.activeElement?.matches('.fc-reveal') || (document.activeElement?.matches('.cr-send') && done === length-1);
      stopMotion();
      announcement = ui.lines[done][1];
      ++done;
      nextDraft();
      if (stage === 'complete') announcement += ' '+ui.done;
      if (save() === false) return;
      redraw();
      if (!quiet) sound('received');
    }
    function writeAnswer() {
      if (stage !== 'typing' || dead || exiting) return;
      if (reduced() || document.hidden) return finish(document.hidden);
      stage = 'writing';
      const reply = ui.lines[done][1];
      const parts = Array.from(reply);
      let shown = 1;
      const at = performance.now(), base = Math.min(1700, Math.max(540, parts.length * 26));
      const duration = window.WarmthMotion?.ms(base) ?? base;
      // Let a fixed reply finish even if frames stop mid-stream.
      timer = setTimeout(() => finish(), duration + 1000);
      store.write(parts[0]);
      view.__textStreams.set(ids[done], store);
      redraw();
      function paint(now) {
        if (stage !== 'writing' || dead || exiting) return;
        if (now - at >= duration) return finish();
        const next = Math.ceil(parts.length * (now - at) / duration);
        if (next > shown) {
          store.write(store.read().text + parts.slice(shown, next).join(''));
          shown = next;
          if (!bubble || !size) follow();
        }
        frame = requestAnimationFrame(paint);
      }
      frame = requestAnimationFrame(paint);
    }
    function send() {
      if (dead || exiting || stage !== 'idle' || done >= length || performance.now() < protect) return;
      // Synchronize the lock before scheduling a paint. Ignore events queued
      // by double taps even when the first reply is immediately revealed.
      protect = performance.now()+280;
      stage = 'typing';
      pin = true;
      announcement = ui.typing;
      if (!reduced()) from = room('draft')?.getBoundingClientRect();
      if (save() === false) return;
      // A suspended embedded view may never deliver the first frame.
      // The first typing frame replaces this guard with the normal delay.
      timer = setTimeout(() => finish(), 1500);
      redraw();
      sound('sent');
    }
    function reveal() { finish(); }
    function example() {
      if (dead || exiting) return;
      exampleRun = true;
      redraw();
      const el = document.querySelector('.fc-mini');
      if (!el) return;
      el.classList.add('merged');
      if (reduced()) return;
      const [note, calendar] = el.children;
      if (!note.animate) return;
      for (const item of [note,calendar]) item.getAnimations().forEach(a => a.cancel());
      const timing = { duration: window.WarmthMotion?.ms(1400) ?? 1400, easing: 'ease-in-out' };
      note.animate([{transform:'none'}, {transform:'scale(1.08)',offset:.24},
        {transform:'translateX(37px) scale(1.08)',offset:.51},
        {transform:'translateX(37px) scale(1.08)',offset:.76},
        {transform:'translateX(11px) scale(.46)'}], timing);
      calendar.animate([{transform:'none'}, {transform:'none',offset:.48},
        {transform:'scale(1.12)',offset:.71},{transform:'translateX(-11px) scale(.46)'}], timing);
    }
    function restart() {
      if (exiting || dead || busy()) return;
      cancelDemo();
      stopMotion();
      protect = 0;
      adopt(fresh());
      pin = true;
      announcement = ui.intro;
      exampleRun = false;
      focused = true;
      save(false, true);
      redraw();
    }
    function leave(skip) {
      if (exiting || dead) return;
      exiting = true;
      if (skip || notice) save(skip);
      stopMotion();
      window.WOS.home();
    }
    function describeRoom() {
      document.title = ui.title;
      document.documentElement.lang = script.locales[locale] ? locale : 'zh-Hant';
    }
    function onLanguage() {
      if (lang() === locale) return;
      if (busy()) finish(true);
      locale = lang();
      ui = script.locales[locale] || script.locales['zh-Hant'];
      describeRoom();
      announcement = '';
      redraw();
    }
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    function cancelDemo() {
      document.querySelectorAll('.fc-demo,.fc-mini i').forEach(item => {
        item.getAnimations?.().forEach(a => a.cancel());
      });
    }
    function suspend() {
      cancelDemo();
      if (busy()) finish(true);
      else if (notice && !dead && !exiting) {
        if (save() !== false && !notice) redraw();
      }
    }
    function preference() {
      if (dead || exiting || !reduced()) return;
      // Host performance updates may repeat without a change of motion
      // policy. Keep the typing interval. writeAnswer checks the policy.
      if (stage === 'typing') cancelDemo();
      else suspend();
    }
    // A frozen page can miss another tab's storage events. Recheck the
    // checkpoint before the next tap, without replaying a send, sound or
    // typing animation. Resume signals can arrive together on iOS.
    let resuming = false;
    function resume(e) {
      if (dead || exiting || resuming || (e.type === 'pageshow' && !e.persisted)) return;
      resuming = true;
      queueMicrotask(() => {
        resuming = false;
        if (dead || exiting || document.hidden ||
            document.documentElement.matches('.wos-covered,.wos-parked') ||
            window.WOS?.isCurrentProfile?.() === false) return;
        // Preserve a locally accepted step after quota trouble. save()
        // checks for a newer attempt, deletion or newer script first.
        if (notice) {
          if (!busy() && save() !== false && !notice) redraw();
        } else refreshProgress();
        resized();
      });
    }
    function onVisibility(e) {
      if (document.hidden) suspend(); else resume(e);
    }
    function intercept(e) {
      if (e.target.id !== 'draft') return;
      if (e.type === 'input') e.target.value = stage === 'idle' ? ui.lines[done][0] : '';
      else e.preventDefault();
    }
    function onKey(e) {
      if (e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      const input = e.target.id === 'draft';
      if (!input && !e.target.closest?.('.cr-send,.fc-reveal,.fc-again,.fc-start,.fc-skip,.fc-demo,.cr-back')) return;
      // The lesson is read-only. A confirmation keystroke or a held
      // shortcut must never advance the lesson or activate the next button.
      if (e.repeat || e.isComposing || e.keyCode === 229) {
        e.preventDefault();
        return;
      }
      if (input && e.key === 'Enter') {
        e.preventDefault();
        if (busy()) reveal(); else send();
      }
    }
    function listen(on) {
      const method = on ? 'addEventListener' : 'removeEventListener';
      room('msglist')?.[method]('scroll', scroll, { passive: true });
      room('msglist')?.[method]('click', tap);
      document[method]('visibilitychange', onVisibility);
      document[method]('warmth:lang', onLanguage);
      document[method]('keydown', onKey);
      for (const event of ['beforeinput','input','paste','drop']) document[method](event,intercept);
      window[method]('storage',onStorage);
      window[method]('pagehide',suspend);
      document[method]('wos:hidden',suspend);
      document[method]('wos:covered',suspend);
      window[method]('resize',resized);
      window[method]('wos:fluid',preference);
      motion?.[method]?.('change',preference);
      document.fonts?.[method]?.('loadingdone',resized);
      document[method]('wos:shown',resume);
      document[method]('wos:uncovered',resume);
      window[method]('pageshow',resume);
    }
    function tap(e) {
      if (!e.target.closest('button') && !window.getSelection()?.toString()) reveal();
    }
    function mount() {
      describeRoom();
      offMotion=window.WarmthMotion?.magnet(document,'.fc-demo,.fc-start,.fc-again,.cr-send');
      listen(true);
      const list = room('msglist');
      if (list) size?.observe(list);
      if (homeBar) size?.observe(homeBar, {box:'border-box'});
      offPrefs = window.WOS?.listenHost?.('yw-cores-change',preference);
      offOwner = window.WOS?.onOwnerChange?.(dispose);
      if (dead) return;
      let replay = false;
      if (location.hash === '#replay') {
        try { replay = !!window.top.YWTutorial?.takeChatReplay?.(); } catch { /* standalone */ }
      }
      if (replay) {
        adopt(fresh());
        redraw();
      }
      save(false, replay);
      painted();
      if (notice) redraw();
    }
    function dispose() {
      if (dead) return;
      dead = true;
      cancelDemo();
      size?.disconnect();
      offPrefs?.();
      offMotion?.();
      offOwner?.();
      listen(false);
      stopMotion();
    }
    const before = read();
    if (before) { adopt(before); synced = true; }

    const t = { ...theme, fs: 15.5, lh: 23, sendBg: 'var(--cr-send)', sendInk: 'var(--cr-send-ink)',
      sendSh: 'none', bf: 'none', mineBd:'none', theirsBd:'none' };
    function values() {
      const msgs = [];
      function add(key, text, mine, stream = false, card = '') {
        const pair = ui.cards[card];
        msgs.push({ mine, theirs: !mine, bub: true, text, mt:'14px', avatarOp:1, meAv:'block',
          mineMax:'84%', radius: mine ? '19px 19px 6px 19px' : '19px 19px 19px 6px',
          csG:'g-first g-last', csName: mine ? ui.you : ui.name, csDay:'', csHt:'',
          xid:(mine ? 'me-' : 'guide-')+key, xLang: locale,
          xStream: stream ? key : '', streaming:String(stream), pick:stream ? reveal : undefined,
          card:pair ? card : '', heading:pair?.[0], detail:pair?.[1], folder:card === 'folder' });
      }
      add('intro',ui.intro,false);
      for (let i=0; i<done; ++i) {
        add(ids[i],ui.lines[i][0],true);
        add(ids[i],ui.lines[i][1],false,false,ids[i]);
      }
      if (busy()) {
        add(ids[done],ui.lines[done][0],true);
        if (stage === 'writing') add(ids[done],store.read().text,false,true);
      }
      const complete = stage === 'complete';
      const turn = Math.min(length,done+1)+'/'+length;
      const npc = { name:ui.name, mark:ui.mark, bg:'var(--wk-btn)', ink:'var(--wk-btn-ink)',
        line:(complete ? ui.done : ui.title)+' · '+turn, lineC:'var(--wk-ink-2)',
        ringB:'1px solid var(--wk-line)', dot:'transparent', deco:'' };
      const off = { frOn:'none', decorated:false, dOn:'none' };
      return { ui, npc, t, msgs, locked:true, complete, learning:!complete, notice,
        busy:busy(), typing:stage === 'typing', blocked:String(stage !== 'idle'),
        demoText:exampleRun ? ui.repeat : ui.demo, example,
        cs:{dark:'',form:'',shape:''}, chv:{t:'none',vis:'visible',shift:'none',shTr:'none'},
        dz:{ n:off,m:off,meMark:ui.you,avR:'50%',meBg:'var(--wk-surface-solid)',meInk:'var(--wk-ink)' },
        xmic:{sendD:'flex'}, sendOp:stage !== 'idle' ? .42 : 1,sendT:'none',
        draft: stage === 'idle' ? ui.lines[done][0] : busy() ? ui.auto : '',
        completed:done, total:length, progress:'scaleX('+(done/length)+')', announcement,
        send, back:() => window.WOS.back(), skip:() => leave(true), exit:() => leave(false), restart, reveal };
    }
    return { values, mount, dispose, painted };
  };
})();
