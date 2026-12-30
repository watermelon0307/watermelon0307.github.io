// Only loaded by Clock.dc.html. Shared helpers live in ../adapters.js.
'use strict';
window.WOS?.bindPageAdapter?.('Clock', function ({
  W
}) {
  // ============================================================
  // 時鐘：計時器交給靈動島在背景倒數，關掉時鐘也會響；回到時鐘時接上剩下的時間
  // ============================================================
  // 時鐘的碼錶在跑：桌寵去拉單槓（關掉時鐘就停）
  W.adapt('Clock', function (inst) {
    var pet = null; try { pet = window.top.WarmthPet; } catch (e) { pet = null; }
    if (!pet || !inst || !inst.state) return;
    var last = null;
    inst.clockPet = function (run) {
      if (last === run) return;
      last = run;
      try { pet.signal('stopwatch', run); } catch { /* 桌寵正在卸載 */ }
    };
    inst.clockPet(!!(inst.clockVisible && inst.state.sw?.run));
  });
  // 時鐘「永恆鐘盤」：一圈超出螢幕的大刻度盤從上方弧進畫面，中央是固定的光學玻璃指針，
  // 外圈讀小時、內圈讀分鐘；手指拖動刻度就能撥動時間（有慣性、會吸附到事件、放開後可彈回現在）。
  // 鬧鐘和收藏的聊天會標在刻度上，指針對到就浮出卡片；撥動時世界城市的時間一起跟著變。
  // 全部畫在模板原本的錶盤 SVG 裡（借它的位置，不改模板）；拿掉這段就還原成原本的錶盤。
  W.adapt('Clock', function (inst) {
    var doc = document;
    if (doc.getElementById('wos-clock-type')) return;
    // WarmthLatin 是 bridge.css 隨站提供的 Cormorant Garamond。
    var SERIF = '"WarmthLatin","Cormorant Garamond","Noto Serif TC","Songti TC",Georgia,serif';
    var MIN = '"Noto Serif TC","Noto Serif JP","Songti TC","Hiragino Mincho ProN","PMingLiU",serif';
    var st = doc.createElement('style');
    st.id = 'wos-clock-type';
    st.textContent =
      '.num.wos-bignum{font-family:' + SERIF + ';font-weight:500;letter-spacing:.02em;font-variant-numeric:lining-nums tabular-nums;' +
        'text-shadow:0 0 22px rgba(167,184,208,.26),0 1px 0 rgba(0,0,0,.28)}' +
      '.num.wos-hero{font-weight:400;letter-spacing:.03em;background:linear-gradient(180deg,#FFFFFF 20%,#C9D3F0 78%,#9AA9CF);' +
        '-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;text-shadow:none;filter:drop-shadow(0 0 16px rgba(154,169,207,.32))}' +
      '.num.wos-hero *{-webkit-text-fill-color:currentColor}' +
      '.kick{font-family:' + SERIF + ';font-style:italic;font-weight:500;letter-spacing:.34em!important;font-size:12.5px!important}' +
      '.wos-src{position:absolute!important;left:-9999px!important;opacity:0!important;pointer-events:none!important}' +
      '.wos-astro-wrap{width:390px!important;height:352px!important;flex:none!important;margin-top:-16px}' +
      '.wos-astro-wrap>span{display:none!important}' +
      'svg.wos-astro{display:block;overflow:hidden!important;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      'svg.wos-astro>:not(.wos-dial){display:none}' +
      /* 六款主題：色票 */
      'svg.wos-astro{--c-ink:#ECF1F8;--c-line:#A7B8D0;--c-gold:#D1B991;--c-lav:#9694B5;--c-board:#202936;--c-hi:#F4F7FF;--c-d1:#FFFFFF;--c-d2:#C9D3F0;--c-d3:#9AA9CF;--c-say:#F4EBD9;--c-date:#9AA9CF;--c-away:#E9DCC0;--c-glow:#A7B8D0;--c-paper:transparent}' +
      'svg.wos-astro.th-clockwork{--c-ink:#F6E9CC;--c-line:#C9A26A;--c-gold:#EDBE6A;--c-lav:#8C6A3F;--c-board:#2A2118;--c-hi:#FFF6DC;--c-d1:#FFF6DC;--c-d2:#E6C88E;--c-d3:#B88A45;--c-say:#F6E9CC;--c-date:#C9A26A;--c-away:#FFD98A;--c-glow:#E0A850}' +
      'svg.wos-astro.th-yesterday{--c-ink:#3A3832;--c-line:#8C8577;--c-gold:#B5654A;--c-lav:#B9AE98;--c-board:#FFFDF8;--c-hi:#2A2925;--c-d1:#2A2925;--c-d2:#3A3832;--c-d3:#5A554B;--c-say:#3A3832;--c-date:#8C8577;--c-away:#B5654A;--c-glow:#FFF6E2;--c-paper:#F4EEE1}' +
      'svg.wos-astro.th-neon{--c-ink:#DDF8FF;--c-line:#56D6FF;--c-gold:#B48CFF;--c-lav:#6E7BFF;--c-board:#070B1A;--c-hi:#FFFFFF;--c-d1:#F2FDFF;--c-d2:#8DEBFF;--c-d3:#52A9FF;--c-say:#DDF8FF;--c-date:#56D6FF;--c-away:#B48CFF;--c-glow:#3D7BFF}' +
      'svg.wos-astro.th-ocean{--c-ink:#DDF5F2;--c-line:#74C9CB;--c-gold:#A8F0E0;--c-lav:#5F8FB5;--c-board:#0A2530;--c-hi:#F2FFFD;--c-d1:#F2FFFD;--c-d2:#9DE3DF;--c-d3:#5BB7C4;--c-say:#DDF5F2;--c-date:#74C9CB;--c-away:#A8F0E0;--c-glow:#2FA7B8}' +
      'svg.wos-astro.th-rose{--c-ink:#F5E4E1;--c-line:#BE8D92;--c-gold:#CBA56E;--c-lav:#8A3345;--c-board:#1A0E12;--c-hi:#FFF2EF;--c-d1:#FFF2EF;--c-d2:#EABBBE;--c-d3:#B8566A;--c-say:#F5E4E1;--c-date:#BE8D92;--c-away:#E7A6AE;--c-glow:#A63A52}' +
      /* 各主題自己的小裝飾 */
      '.wos-dial .ca-paper{fill:var(--c-paper,transparent)}' +
      '.wos-dial .ca-gears{opacity:.3;transition:opacity .5s}.th-clockwork .ca-gears{opacity:.85}.th-yesterday .ca-gears{opacity:.22}' +
      '.wos-dial .ca-scan,.wos-dial .ca-bub,.wos-dial .ca-rip{opacity:0;transition:opacity .5s;pointer-events:none}' +
      '.th-neon .ca-scan{opacity:1;animation:caScan 1.2s linear infinite}@keyframes caScan{to{transform:translateY(4px)}}' +
      '.th-neon .ca-dig{filter:drop-shadow(0 0 7px rgba(86,214,255,.7))}.th-neon .ca-hr{filter:drop-shadow(0 0 3px rgba(86,214,255,.6))}' +
      '.th-ocean .ca-bub{opacity:1}.wos-dial .ca-bub circle{fill:none;stroke:var(--c-gold,#A8F0E0);stroke-width:.8;transform-box:fill-box;animation:caBub 7s ease-in infinite}' +
      '@keyframes caBub{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:.8}100%{transform:translateY(-190px) scale(1.5);opacity:0}}' +
      '.th-liquid .ca-rip,.th-ocean .ca-rip{opacity:1}.wos-dial .ca-rip ellipse{fill:none;stroke:var(--c-line,#A7B8D0);stroke-width:.7;transform-box:fill-box;transform-origin:center;animation:caRip 4.8s ease-out infinite}' +
      '@keyframes caRip{0%{transform:scale(.3);opacity:0}20%{opacity:.5}100%{transform:scale(1.5);opacity:0}}' +
      /* 立體時鐘開著：平面的刻度環、指針、主畫面、數字都收起來，只留下面的日期、提示和事件卡 */
      'svg.wos-astro.c3on .ca-rings,svg.wos-astro.c3on .ca-ptr,svg.wos-astro.c3on .ca-cp,svg.wos-astro.c3on .ca-say,svg.wos-astro.c3on .ca-dig,svg.wos-astro.c3on .ca-rip,svg.wos-astro.c3on .ca-scan,svg.wos-astro.c3on .ca-bub,svg.wos-astro.c3on .ca-paper,svg.wos-astro.c3on .ca-gears{display:none!important}' +
      'svg.wos-astro.c3on .ca-date{transform:none!important;font-family:inherit!important;font-size:12.5px!important}' +
      /* 各主題的主畫面：只有自己的主題顯示；懷錶打開時讓開 */
      '.wos-dial .ca-cp{display:none;pointer-events:none;transition:opacity .3s ease}.wos-dial.locket .ca-cp{opacity:0}' +
      '.th-liquid .ca-cp-liquid,.th-clockwork .ca-cp-clockwork,.th-yesterday .ca-cp-yesterday,.th-neon .ca-cp-neon,.th-ocean .ca-cp-ocean,.th-rose .ca-cp-rose{display:inline}' +
      '.th-clockwork .ca-dig,.th-clockwork .ca-say,.th-yesterday .ca-dig,.th-neon .ca-dig,.th-neon .ca-say{display:none}' +
      '.th-clockwork .ca-date{transform:translateY(-116px)}.th-clockwork .ca-tip{display:none}.th-yesterday .ca-date{transform:translateY(16px)}.th-yesterday .ca-say{transform:translateY(-10px)}' +
      '.th-neon .ca-date{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;fill:#8DEBFF;letter-spacing:.14em;font-size:10.5px}' +
      '.th-rose svg,.th-rose .ca-dig{filter:drop-shadow(0 1px 0 rgba(0,0,0,.6))}.th-rose{--c-d1:#FFF0CC!important;--c-d2:#E0BD7A!important;--c-d3:#A9824C!important}' +
      '.wos-dial .ca-iri{opacity:0;transition:opacity .4s}.th-liquid .ca-iri{opacity:.85}' +
      '.wos-dial .ca-blob{filter:blur(9px);transform-box:fill-box;transform-origin:center;animation:caBlob 8s ease-in-out infinite alternate}@keyframes caBlob{from{transform:translate(-14px,0) scale(1,1)}to{transform:translate(16px,-4px) scale(1.2,.78)}}' +
      '.wos-dial .ca-wave{animation:caWave 5s linear infinite}@keyframes caWave{to{transform:translateX(-80px)}}' +
      '.wos-dial .ca-bal{transform-box:fill-box;transform-origin:center;animation:caBal .9s ease-in-out infinite alternate}@keyframes caBal{from{transform:rotate(-44deg)}to{transform:rotate(44deg)}}' +
      '.wos-dial .ca-en{font-family:' + SERIF + ';font-weight:600;font-size:8px;fill:#2A2118;dominant-baseline:central}.wos-dial .ca-en.k{font-size:10.5px}' +
      '.wos-dial .ca-fd{font-family:"Helvetica Neue",Arial,"PingFang TC",sans-serif;font-weight:700;font-size:56px;fill:#F4EEE1;dominant-baseline:central;transform-box:fill-box;transform-origin:center}' +
      '.wos-dial .ca-fd.flip{animation:caFlip .36s ease-in-out}@keyframes caFlip{0%{transform:scaleY(1)}46%,54%{transform:scaleY(.02)}100%{transform:scaleY(1)}}' +
      '.wos-dial .ca-nd{font-family:ui-monospace,"SF Mono",Menlo,"Roboto Mono",Consolas,monospace;font-size:60px;font-weight:300;letter-spacing:3px}' +
      '.wos-dial .ca-nm{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:8px;fill:#56D6FF;letter-spacing:.18em}' +
      '.wos-dial .holo{animation:caHolo 4.2s steps(1) infinite}@keyframes caHolo{0%,90%,100%{transform:none;opacity:1}91%{transform:translateX(3px) skewX(-8deg);opacity:.8}93%{transform:translateX(-2px);opacity:.95}95%{transform:none;opacity:.65}97%{opacity:1}}' +
      '.wos-dial .ca-nbar{animation:caNbar 3.2s linear infinite}@keyframes caNbar{from{transform:translateY(0)}to{transform:translateY(108px)}}' +
      '.wos-dial .ca-ray{transform-box:fill-box;transform-origin:50% 0;animation:caRay 9s ease-in-out infinite alternate}@keyframes caRay{from{transform:skewX(-4deg);opacity:.4}to{transform:skewX(5deg);opacity:.85}}' +
      '.wos-dial .ca-jel{transform-box:fill-box;transform-origin:50% 0;animation:caJel 5.2s ease-in-out infinite alternate}@keyframes caJel{from{transform:scale(1,1)}to{transform:scale(1.05,.93)}}' +
      '.wos-dial .ca-ten{transform-box:fill-box;transform-origin:50% 0;animation:caTen 4.6s ease-in-out infinite alternate}@keyframes caTen{from{transform:skewX(-8deg)}to{transform:skewX(8deg)}}' +
      '.wos-dial .ca-shopb{cursor:pointer}' +
      /* 工坊 */
      '#wos-ck-shop{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:flex-end;background:rgba(6,9,20,.5);animation:wosLkIn .25s ease both}' +
      '#wos-ck-shop .sh{width:100%;padding:10px 18px calc(env(safe-area-inset-bottom,0px) + 18px);border-radius:28px 28px 0 0;background:linear-gradient(180deg,rgba(32,41,54,.97),rgba(16,21,30,.98));box-shadow:inset 0 1px 0 rgba(236,241,248,.22),0 -20px 60px rgba(0,0,0,.5);animation:wosCkUp .38s cubic-bezier(.2,1,.3,1) both;color:#ECF1F8}' +
      '@keyframes wosCkUp{from{transform:translateY(40%);opacity:0}to{transform:none;opacity:1}}' +
      '#wos-ck-shop .grip{display:block;width:38px;height:4px;border-radius:2px;background:rgba(236,241,248,.25);margin:0 auto 14px}' +
      '#wos-ck-shop h3{margin:0 4px 14px;font-family:' + SERIF + ';font-weight:600;font-size:20px;letter-spacing:.12em}#wos-ck-shop h3 small{display:block;margin-top:3px;font-style:italic;font-weight:500;font-size:12px;letter-spacing:.3em;color:#A7B8D0}' +
      '#wos-ck-shop .gr{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}' +
      '#wos-ck-shop .gr button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 4px 12px;border:0;border-radius:18px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(167,184,208,.16);color:#ECF1F8;cursor:pointer}' +
      '#wos-ck-shop .gr button.on{background:rgba(209,185,145,.1);box-shadow:inset 0 0 0 1.4px #D1B991}' +
      '#wos-ck-shop .sw{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),0 6px 14px -6px rgba(0,0,0,.6)}' +
      '#wos-ck-shop .gr b{font-size:13px;font-weight:600;letter-spacing:.06em}#wos-ck-shop .gr small{font-family:' + SERIF + ';font-size:9.5px;letter-spacing:.14em;color:#A7B8D0}' +
      '#wos-ck-shop .tg{display:flex;align-items:center;gap:12px;width:100%;margin-top:12px;padding:13px 14px;border:0;border-radius:18px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(167,184,208,.16);color:#ECF1F8;text-align:left;cursor:pointer}' +
      '#wos-ck-shop .tg span{flex:1}#wos-ck-shop .tg b{display:block;font-size:14px;font-weight:600}#wos-ck-shop .tg small{display:block;margin-top:3px;font-size:11.5px;color:#A7B8D0;line-height:1.5}' +
      '#wos-ck-shop .tg i{flex:none;width:44px;height:26px;border-radius:13px;background:rgba(167,184,208,.25);position:relative;transition:background .2s}#wos-ck-shop .tg i::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#ECF1F8;transition:transform .2s}' +
      '#wos-ck-shop .tg.on i{background:#D1B991}#wos-ck-shop .tg.on i::after{transform:translateX(18px)}' +
      '#wos-ck-shop .ok{display:block;width:100%;height:46px;margin-top:12px;border:0;border-radius:23px;background:#ECF1F8;color:#10151E;font-size:14px;font-weight:700;letter-spacing:.2em;cursor:pointer}' +
      '.wos-dial text{pointer-events:none;text-anchor:middle}' +
      '.wos-dial .ca-hr{font-family:' + SERIF + ';font-weight:600;font-size:19px;fill:var(--c-ink,#ECF1F8);font-variant-numeric:lining-nums;letter-spacing:.02em}' +
      '.wos-dial .ca-hr.n{fill:var(--c-line,#A7B8D0)}' +
      '.wos-dial .ca-mn{font-family:' + SERIF + ';font-weight:500;font-size:11px;fill:var(--c-line,#A7B8D0);fill-opacity:.85;font-variant-numeric:lining-nums}' +
      '.wos-dial .ca-say{font-family:' + MIN + ';font-weight:900;font-size:22px;fill:var(--c-say,#F4EBD9);letter-spacing:.08em}' +
      '.wos-dial .ca-say .ap{fill:var(--c-gold,#D1B991)}' +
      '.wos-dial .ca-dig{font-family:' + SERIF + ';font-weight:500;font-size:66px;fill:url(#caDigits);letter-spacing:.02em;font-variant-numeric:lining-nums tabular-nums;transition:fill .3s}' +
      '.wos-dial .ca-sec{font-size:21px;fill:var(--c-line,#A7B8D0);font-weight:500}' +
      '.wos-dial.away .ca-dig{fill:var(--c-away,#E9DCC0)}.wos-dial.away .ca-sec{display:none}' +
      '.wos-dial .ca-date{font-size:12.5px;fill:var(--c-date,#9AA9CF);letter-spacing:.06em;font-family:inherit}' +
      '.wos-dial .ca-sub{font-size:11.5px;fill:var(--c-line,#A7B8D0);fill-opacity:.5;letter-spacing:.14em;font-family:inherit;transition:fill .3s}' +
      '.wos-dial.away .ca-sub{fill:var(--c-gold,#D1B991);fill-opacity:1;letter-spacing:.05em}' +
      '.wos-dial .ca-tip{font-size:10.5px;fill:var(--c-line,#A7B8D0);fill-opacity:.5;letter-spacing:.14em;font-family:inherit}' +
      '.wos-dial .ca-fadeable{transition:opacity .24s ease}.wos-dial.carded .ca-fadeable{opacity:0}' +
      '.wos-dial .ca-card{opacity:0;transform:translateY(6px);transition:opacity .24s ease,transform .24s ease;pointer-events:none}' +
      '.wos-dial.carded .ca-card{opacity:1;transform:none;pointer-events:auto;cursor:pointer}' +
      '.wos-dial .ca-card .t1{font-size:10.5px;fill:var(--c-line,#A7B8D0);letter-spacing:.16em;text-anchor:start;font-family:inherit}' +
      '.wos-dial .ca-card .t2{font-family:' + SERIF + ';font-size:14.5px;fill:var(--c-ink,#ECF1F8);text-anchor:start;letter-spacing:.02em}' +
      '.wos-dial .ca-card .t3{font-family:' + SERIF + ';font-size:13px;fill:var(--c-gold,#D1B991);text-anchor:end;font-variant-numeric:lining-nums}' +
      '.wos-dial .ca-pill{opacity:0;pointer-events:none;transition:opacity .25s ease;cursor:pointer}.wos-dial.away .ca-pill{opacity:1;pointer-events:auto}' +
      '.wos-dial .ca-pill text{font-size:11px;fill:var(--c-ink,#ECF1F8);letter-spacing:.1em;font-family:inherit}' +
      '.wos-dial .ca-now{opacity:0;transition:opacity .3s}.wos-dial.away .ca-now{opacity:1}' +
      '.wos-dial .ca-say,.wos-dial .ca-dig{transition:opacity .3s ease,fill .3s}' +
      '.wos-dial.locket .ca-say,.wos-dial.locket .ca-dig,.wos-dial.locket .ca-date,.wos-dial.locket .ca-sub{opacity:0}' +
      /* 懷錶：外殼、錶冠、可掀的錶蓋（真的 3D 鉸鏈） */
      '.wos-pw{position:absolute;left:50%;top:' + (244 / 352 * 100).toFixed(3) + '%;width:0;height:0;pointer-events:none;perspective:820px;z-index:3;' +
        'transform:translateY(80px) scale(.185);transition:transform .62s cubic-bezier(.2,1.1,.3,1),opacity .3s ease}' +
      '.wos-pw.open{transform:translateX(12px)}.wos-pw.hide{opacity:0}' +
      '.wos-pw *{pointer-events:none}' +
      '.pw-spin,.pw-tilt{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}' +
      '.wos-pw:not(.open) .pw-spin{animation:wosPwSwing 3.2s ease-in-out infinite alternate;transform-origin:0 -150px}' +
      '.wos-pw.spin .pw-spin{animation:wosPwSpin .9s cubic-bezier(.2,.9,.3,1) both}' +
      '@keyframes wosPwSwing{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}' +
      '@keyframes wosPwSpin{from{transform:rotateY(-360deg)}to{transform:rotateY(0deg)}}' +
      '.pw-case{position:absolute;left:-110px;top:-110px;width:220px;height:220px;border-radius:50%;padding:6px;' +
        'background:conic-gradient(from 215deg,#F6E8C9,#B78F56,#FBF1DA,#A57E48,#F0DCB4,#C39B63,#FAEFD6,#B08650,#F6E8C9);' +
        'box-shadow:0 16px 34px -12px rgba(4,8,22,.8),inset 0 0 0 1px rgba(255,255,255,.55),inset 0 -2px 4px rgba(90,60,20,.4)}' +
      '.pw-face{display:block;width:208px;height:208px;border-radius:50%;box-shadow:inset 0 2px 6px rgba(90,70,40,.35)}' +
      '.pw-bow{position:absolute;left:-9px;top:-128px;width:18px;height:20px;border-radius:5px 5px 3px 3px;background:linear-gradient(90deg,#B78F56,#F6E8C9 45%,#C39B63);box-shadow:inset 0 0 0 .6px rgba(90,60,20,.5)}' +
      '.pw-bow::before{content:"";position:absolute;left:-10px;top:-30px;width:32px;height:32px;border-radius:50%;border:4px solid #D8B77C;box-shadow:inset 0 0 0 .8px #8E6E3C,0 0 0 .8px #8E6E3C}' +
      '.pw-hinge{position:absolute;left:-117px;top:-12px;width:9px;height:24px;border-radius:4px;background:linear-gradient(90deg,#A57E48,#F0DCB4,#B78F56);box-shadow:0 0 0 .6px rgba(90,60,20,.5)}' +
      '.pw-lid{position:absolute;left:-110px;top:-110px;width:220px;height:220px;transform-style:preserve-3d;transform-origin:0 50%;transform:translateZ(2px) rotateY(0deg);transition:transform .9s cubic-bezier(.3,.9,.25,1.05) .28s}' +
      '.wos-pw.open .pw-lid{transform:translateZ(2px) rotateY(-107deg)}' +
      '.wos-pw.closing .pw-lid{transition-delay:0s;transition-duration:.55s}' +
      '.wos-pw.closing{transition-delay:.42s}' +
      '.pw-out,.pw-in{position:absolute;inset:0;border-radius:50%;-webkit-backface-visibility:hidden;backface-visibility:hidden}' +
      '.pw-out{background:repeating-conic-gradient(from 0deg,rgba(120,84,30,.16) 0deg 1.5deg,rgba(255,250,235,.14) 1.5deg 3deg),radial-gradient(circle at 36% 28%,#FBF1DA,#D9BC86 46%,#A9824C 100%);' +
        'box-shadow:inset 0 0 0 1px rgba(255,255,255,.6),inset 0 0 0 7px rgba(170,130,70,.35),inset 0 0 0 8px rgba(255,250,235,.5),inset 0 -8px 18px rgba(90,60,20,.4);display:flex;align-items:center;justify-content:center}' +
      '.pw-out::before{content:"";position:absolute;inset:26px;border-radius:50%;box-shadow:0 0 0 1px rgba(120,84,30,.45),0 0 0 2.5px rgba(255,250,235,.35),inset 0 0 0 1px rgba(120,84,30,.3)}' +
      '.pw-out b{position:relative;width:70px;height:70px;background:radial-gradient(circle at 40% 34%,#FFF8E6,#C9A066);clip-path:polygon(50% 0,58% 40%,100% 50%,58% 60%,50% 100%,42% 60%,0 50%,42% 40%);filter:drop-shadow(0 1px 1px rgba(90,60,20,.6))}' +
      '.pw-in{transform:rotateY(180deg);background:radial-gradient(circle at 60% 30%,#FFFDF6,#EBDDBE 55%,#C9AE7A);box-shadow:inset 0 0 0 7px rgba(170,130,70,.4),inset 0 0 0 8px rgba(255,250,235,.6),inset 0 6px 16px rgba(90,60,20,.3);display:flex;align-items:center;justify-content:center}' +
      '.pw-in span{font-family:' + SERIF + ';font-style:italic;font-size:17px;line-height:1.35;letter-spacing:.08em;color:rgba(110,80,36,.75);text-align:center}' +
      '.wos-dial .ca-pol{filter:drop-shadow(0 1.6px 2.4px rgba(70,56,30,.3))}' +
      '.wos-dial .ca-hubt{font-family:' + SERIF + ';font-weight:600;font-size:13px;fill:#2A2F45;dominant-baseline:central;font-variant-numeric:lining-nums}' +
      '.wos-dial .ca-cap{font-family:"Iansui","Noto Sans TC",sans-serif;font-size:6.4px;fill:#8A7C66;dominant-baseline:central}' +
      '#wos-lk-view{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;background:rgba(6,9,20,.78);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);animation:wosLkIn .3s ease both}' +
      '#wos-lk-view .pol{background:#fff;padding:14px 14px 0;border-radius:6px;box-shadow:0 30px 70px -20px rgba(0,0,0,.8);transform:rotate(-2.2deg);animation:wosLkPol .5s cubic-bezier(.2,1.2,.3,1) both}' +
      '#wos-lk-view img{display:block;width:260px;height:260px;object-fit:cover;border-radius:2px;background:#F3ECDF}' +
      '#wos-lk-view .cap{height:54px;display:flex;align-items:center;justify-content:center;font-family:"Iansui","Noto Sans TC",sans-serif;font-size:19px;color:#6E6558;letter-spacing:.08em}' +
      '#wos-lk-view .bt{display:flex;gap:10px}' +
      '#wos-lk-view button{height:40px;padding:0 18px;border:0;border-radius:20px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(236,241,248,.3);color:#ECF1F8;font-size:13px;letter-spacing:.12em;cursor:pointer}' +
      '@keyframes wosLkIn{from{opacity:0}to{opacity:1}}@keyframes wosLkPol{from{opacity:0;transform:translateY(30px) rotate(6deg) scale(.86)}to{opacity:1;transform:rotate(-2.2deg)}}' +
      '.wos-dial .ca-ptr{transition:transform .14s ease;transform-box:fill-box;transform-origin:50% 0}.wos-dial.grab .ca-ptr{transform:scale(1.04)}' +
      '.wos-dial .ca-glass{transition:fill-opacity .18s}.wos-dial.grab .ca-glass{fill-opacity:1.6}';
    doc.head.appendChild(st);

    function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
    function lang() { var l = 'zh-Hant'; try { l = window.WarmthI18n ? window.WarmthI18n.lang() : (localStorage.getItem('warmth.lang') || 'zh-Hant'); } catch (e) { /* 略過 */ } return l; }
    var NS = 'http://www.w3.org/2000/svg', CX = 195, CY = 362, R0 = 330, R1 = 276, R2 = 252, R3 = 220, RAD = Math.PI / 180;
    function E(tag, at, parent) { var e = doc.createElementNS(NS, tag); for (var k in at || {}) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; }
    function pt(r, a) { return (CX + r * Math.sin(a * RAD)).toFixed(2) + ' ' + (CY - r * Math.cos(a * RAD)).toFixed(2); }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function gearPath(r, teeth) {
      var d = '', n = teeth * 4, ri = r * 0.86;
      for (var i = 0; i < n; i++) {
        var k = i % 4, rad = (k === 1 || k === 2) ? r : ri;
        var ang = (i + (k === 1 ? 0.22 : k === 3 ? 0.22 : -0.22 + (k === 0 ? 0.44 : 0))) / n * Math.PI * 2;
        d += (i ? 'L' : 'M') + (rad * Math.cos(ang)).toFixed(2) + ' ' + (rad * Math.sin(ang)).toFixed(2);
      }
      return d + 'Z';
    }
    function rot(el, deg) { el.setAttribute('transform', 'rotate(' + deg.toFixed(3) + ' ' + CX + ' ' + CY + ')'); }
    function rot2(el, deg) { el.setAttribute('transform', 'rotate(' + deg.toFixed(2) + ' 195 244)'); }

    var D = null, hero = null, dateEl = null, dateTail = '';
    function buildDial(svg) {
      if (svg.querySelector('.wos-dial')) return;
      svg.setAttribute('viewBox', '0 0 390 352'); svg.setAttribute('width', '390'); svg.setAttribute('height', '352');
      svg.classList.add('wos-astro');
      if (svg.parentElement) svg.parentElement.classList.add('wos-astro-wrap');
      var g = E('g', { 'class': 'wos-dial' }, svg), defs = E('defs', {}, g), i, a, p;
      var fg = E('radialGradient', { id: 'caFadeG', cx: CX, cy: 120, r: 262, gradientUnits: 'userSpaceOnUse' }, defs);
      E('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': 1 }, fg); E('stop', { offset: '.8', 'stop-color': '#fff', 'stop-opacity': .5 }, fg); E('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': 0 }, fg);
      E('rect', { x: -40, y: -40, width: 470, height: 440, fill: 'url(#caFadeG)' }, E('mask', { id: 'caFade', maskUnits: 'userSpaceOnUse', x: -40, y: -40, width: 470, height: 440 }, defs));
      var dgr = E('linearGradient', { id: 'caDigits', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      E('stop', { offset: '.1', 'stop-color': '#FFFFFF' }, dgr); E('stop', { offset: '.75', 'stop-color': '#C9D3F0' }, dgr); E('stop', { offset: '1', 'stop-color': '#9AA9CF' }, dgr);
      var gl = E('linearGradient', { id: 'caGlass', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      E('stop', { offset: '0', 'stop-color': '#ECF1F8', 'stop-opacity': .26 }, gl); E('stop', { offset: '.55', 'stop-color': '#A7B8D0', 'stop-opacity': .1 }, gl); E('stop', { offset: '1', 'stop-color': '#ECF1F8', 'stop-opacity': .04 }, gl);
      var gw = E('radialGradient', { id: 'caGlow', cx: CX, cy: 150, r: 200, gradientUnits: 'userSpaceOnUse' }, defs);
      E('stop', { offset: '0', 'stop-color': '#A7B8D0', 'stop-opacity': .13 }, gw); E('stop', { offset: '1', 'stop-color': '#A7B8D0', 'stop-opacity': 0 }, gw);
      // 主題底：昨日時間的紙卡、時段光影、霓虹的掃描線、深海的氣泡、薔薇、液態的水波（各主題用 CSS 開關）
      E('rect', { x: 10, y: 4, width: 370, height: 344, rx: 28, 'class': 'ca-paper' }, g);
      var sg = E('linearGradient', { id: 'caSky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs), sk0 = E('stop', { offset: '0', 'stop-color': '#121846', 'stop-opacity': 0 }, sg), sk1 = E('stop', { offset: '1', 'stop-color': '#121846', 'stop-opacity': 0 }, sg);
      var sm = E('radialGradient', { id: 'caSkyG', cx: CX, cy: 176, r: 200, gradientUnits: 'userSpaceOnUse' }, defs);   // 光只染中間，到鐘盤邊界前就淡掉，不露出方形的邊
      E('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': 1 }, sm); E('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': .85 }, sm); E('stop', { offset: '.86', 'stop-color': '#fff', 'stop-opacity': 0 }, sm);
      E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'url(#caSkyG)' }, E('mask', { id: 'caSkyM', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 390, height: 352 }, defs));
      E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'url(#caSky)', mask: 'url(#caSkyM)' }, g);
      var sp = E('pattern', { id: 'caScan', width: 4, height: 4, patternUnits: 'userSpaceOnUse' }, defs); E('rect', { width: 4, height: 1, fill: '#56D6FF', 'fill-opacity': .13 }, sp);
      E('rect', { x: 0, y: -8, width: 390, height: 368, fill: 'url(#caScan)', 'class': 'ca-scan' }, g);
      var bub = E('g', { 'class': 'ca-bub' }, g);
      [[60, 330, 3, 0], [118, 344, 2, 2.2], [286, 336, 3.4, 1.1], [336, 346, 2.2, 3.4], [214, 348, 1.8, 4.3], [170, 340, 2.6, 5.2]].forEach(function (q) { E('circle', { cx: q[0], cy: q[1], r: q[2], style: 'animation-delay:' + q[3] + 's' }, bub); });
      var rip = E('g', { 'class': 'ca-rip' }, g); E('ellipse', { cx: CX, cy: 268, rx: 96, ry: 9 }, rip); E('ellipse', { cx: CX, cy: 268, rx: 96, ry: 9, style: 'animation-delay:2.4s' }, rip);
      E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'url(#caGlow)' }, g);
      // 底角的齒輪（跟著時間慢慢咬合）
      var gears = E('g', { 'class': 'ca-gears' }, g), GS = [];
      [[26, 356, 50, 22, 1, 0, '#A7B8D0'], [92, 372, 22, 10, -2.2, 9, '#D1B991'], [366, 354, 40, 18, -1.22, 4, '#A7B8D0'], [318, 378, 18, 8, 2.75, 0, '#9694B5']].forEach(function (q) {
        var wr = E('g', { transform: 'translate(' + q[0] + ' ' + q[1] + ')' }, gears), gg = E('g', {}, wr);
        E('path', { d: gearPath(q[2], q[3]), fill: 'none', stroke: q[6], 'stroke-width': .9, 'stroke-linejoin': 'round' }, gg);
        E('circle', { r: (q[2] * 0.62).toFixed(1), fill: 'none', stroke: q[6], 'stroke-width': .6 }, gg); E('circle', { r: (q[2] * 0.16).toFixed(1), fill: 'none', stroke: q[6], 'stroke-width': .8 }, gg);
        for (var k = 0; k < 3; k++) { var an = k * Math.PI / 3, x = q[2] * 0.62 * Math.cos(an), y = q[2] * 0.62 * Math.sin(an); E('line', { x1: (-x).toFixed(1), y1: (-y).toFixed(1), x2: x.toFixed(1), y2: y.toFixed(1), stroke: q[6], 'stroke-width': .6 }, gg); }
        GS.push({ el: gg, k: q[4], o: q[5] });
      });
      var rings = E('g', { mask: 'url(#caFade)', 'class': 'ca-rings' }, g);
      // 固定的細環
      [[R0, .9, .7], [R0 + 5, .5, .3], [R1, .6, .4], [R2, .6, .4], [R3, .8, .55]].forEach(function (c) { E('circle', { cx: CX, cy: CY, r: c[0], fill: 'none', stroke: '#A7B8D0', 'stroke-width': c[1], 'stroke-opacity': c[2] }, rings); });
      // 小時環（24 小時一圈）
      var gH = E('g', {}, rings);
      [[270, 360], [0, 90]].forEach(function (s) {
        E('path', { d: 'M' + pt(314, s[0]) + 'A314 314 0 0 1 ' + pt(314, s[1]) + 'L' + pt(R1, s[1]) + 'A' + R1 + ' ' + R1 + ' 0 0 0 ' + pt(R1, s[0]) + 'Z', fill: '#9694B5', 'fill-opacity': .075 }, gH);
      });
      var tA = '', tB = '', tC = '';
      for (i = 0; i < 144; i++) { a = i * 2.5; var len = i % 6 === 0 ? 16 : (i % 3 === 0 ? 10 : 5), seg = 'M' + pt(R0, a) + 'L' + pt(R0 - len, a); if (i % 6 === 0) tA += seg; else if (i % 3 === 0) tB += seg; else tC += seg; }
      E('path', { d: tA, stroke: '#ECF1F8', 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round' }, gH);
      E('path', { d: tB, stroke: '#A7B8D0', 'stroke-width': .9, fill: 'none' }, gH);
      E('path', { d: tC, stroke: '#A7B8D0', 'stroke-width': .6, 'stroke-opacity': .55, fill: 'none' }, gH);
      for (i = 0; i < 24; i++) { var tx = E('text', { x: CX, y: CY - 292, transform: 'rotate(' + i * 15 + ' ' + CX + ' ' + CY + ')', 'class': 'ca-hr' + (i >= 6 && i < 18 ? '' : ' n') }, gH); tx.textContent = pad(i); }
      // 正午的太陽、午夜的月亮（刻在小時環內側）
      var su = E('g', { transform: 'rotate(180 ' + CX + ' ' + CY + ') translate(' + (CX + 22) + ' ' + (CY - 299) + ')' }, gH);
      E('circle', { r: 3, fill: '#D1B991' }, su); for (i = 0; i < 8; i++) { a = i * 45 * RAD; E('line', { x1: (4.6 * Math.cos(a)).toFixed(1), y1: (4.6 * Math.sin(a)).toFixed(1), x2: (6.4 * Math.cos(a)).toFixed(1), y2: (6.4 * Math.sin(a)).toFixed(1), stroke: '#D1B991', 'stroke-width': .8, 'stroke-linecap': 'round' }, su); }
      E('path', { d: 'M3.2 -3.4A4.6 4.6 0 1 0 3.2 3.4A3.6 3.6 0 1 1 3.2 -3.4Z', fill: '#ECF1F8', transform: 'translate(' + (CX + 22) + ' ' + (CY - 299) + ')' }, gH);
      var gEv = E('g', {}, rings);
      // 分鐘環（一小時一圈）
      var gM = E('g', {}, rings), mA = '', mB = '';
      for (i = 0; i < 60; i++) { a = i * 6; var s2 = 'M' + pt(R2, a) + 'L' + pt(R2 - (i % 5 ? 4 : 8), a); if (i % 5) mB += s2; else mA += s2; }
      E('path', { d: mA, stroke: '#ECF1F8', 'stroke-width': 1, fill: 'none', 'stroke-opacity': .9 }, gM);
      E('path', { d: mB, stroke: '#A7B8D0', 'stroke-width': .6, fill: 'none', 'stroke-opacity': .6 }, gM);
      for (i = 0; i < 12; i++) { var tm = E('text', { x: CX, y: CY - 230, transform: 'rotate(' + i * 30 + ' ' + CX + ' ' + CY + ')', 'class': 'ca-mn' }, gM); tm.textContent = pad(i * 5); }
      // ── 各主題自己的主畫面（結構不一樣，不只是換色）──
      function grad(id, kind, at, stops) { var q = E(kind, Object.assign({ id: id }, at), defs); stops.forEach(function (sx) { E('stop', { offset: sx[0], 'stop-color': sx[1], 'stop-opacity': sx[2] == null ? 1 : sx[2] }, q); }); }
      function mkGear(parent, x, y, r, teeth, col, k, o) {
        var wr = E('g', { transform: 'translate(' + x + ' ' + y + ')' }, parent), gg = E('g', {}, wr);
        E('path', { d: gearPath(r, teeth), fill: col, 'fill-opacity': .16, stroke: col, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }, gg);
        E('circle', { r: (r * 0.62).toFixed(1), fill: 'none', stroke: col, 'stroke-width': .9 }, gg); E('circle', { r: (r * 0.18).toFixed(1), fill: col, 'fill-opacity': .5, stroke: col, 'stroke-width': .8 }, gg);
        for (var n = 0; n < 3; n++) { var an = n * Math.PI / 3, x1 = r * 0.62 * Math.cos(an), y1 = r * 0.62 * Math.sin(an); E('line', { x1: (-x1).toFixed(1), y1: (-y1).toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1), stroke: col, 'stroke-width': 1 }, gg); }
        GS.push({ el: gg, k: k, o: o });
      }
      // 液態時序：虹彩的流體光斑和一道起伏的水面
      grad('caIri', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#FFC2E4'], ['.5', '#BFE6FF'], ['1', '#D6C4FF']]);
      var lq = E('g', { 'class': 'ca-cp ca-cp-liquid' }, g);
      E('ellipse', { cx: 150, cy: 236, rx: 86, ry: 40, fill: 'url(#caIri)', 'fill-opacity': .2, 'class': 'ca-blob' }, lq);
      E('ellipse', { cx: 250, cy: 244, rx: 70, ry: 34, fill: 'url(#caIri)', 'fill-opacity': .16, 'class': 'ca-blob', style: 'animation-delay:-4s' }, lq);
      var wv = 'M-80 0'; for (i = 0; i < 16; i++) wv += 'q20 ' + (i % 2 ? 7 : -7) + ' 40 0';
      // 動畫用的 CSS transform 會蓋掉元素自己的 transform 屬性，所以位移放在外層
      E('path', { d: wv, fill: 'none', stroke: 'url(#caIri)', 'stroke-width': 1.2, 'stroke-opacity': .8, 'class': 'ca-wave' }, E('g', { transform: 'translate(0 272)' }, lq));
      E('path', { d: wv, fill: 'none', stroke: '#ECF1F8', 'stroke-width': .6, 'stroke-opacity': .4, 'class': 'ca-wave', style: 'animation-duration:7.5s' }, E('g', { transform: 'translate(-20 279)' }, lq));
      // 古董機芯：裸露的黃銅輪系、擺輪、琺瑯面盤配藍鋼指針
      grad('caBrass', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#F8E6B8'], ['.3', '#B88A45'], ['.55', '#F3DCA4'], ['.8', '#8E6E3C'], ['1', '#E9CD92']]);
      grad('caEnamel', 'radialGradient', { cx: '.4', cy: '.32', r: '.8' }, [['0', '#FFFEF9'], ['.6', '#F4EDDD'], ['1', '#D9CDB4']]);
      var cw = E('g', { 'class': 'ca-cp ca-cp-clockwork' }, g), ex = 195, ey = 232;
      mkGear(cw, 118, 250, 50, 26, '#C9A26A', 1.4, 0); mkGear(cw, 274, 240, 42, 22, '#E3B565', -1.655, 5); mkGear(cw, 196, 304, 24, 12, '#B88A45', 3.03, 0); mkGear(cw, 316, 300, 17, 9, '#C9A26A', 4.04, 10); mkGear(cw, 70, 318, 20, 10, '#E3B565', -3.64, 3);
      var bal = E('g', { transform: 'translate(84 190)' }, cw), bw = E('g', { 'class': 'ca-bal' }, bal);
      E('circle', { r: 17, fill: 'none', stroke: '#E3B565', 'stroke-width': 2.2 }, bw); E('path', { d: 'M-17 0H17M0-17V17', stroke: '#E3B565', 'stroke-width': 1.1 }, bw);
      E('path', { d: 'M0 0c3 0 4 3 2 5c-3 3-8 0-7-5c1-6 9-8 13-3', fill: 'none', stroke: '#F6E9CC', 'stroke-width': .6 }, bw); E('circle', { r: 2.6, fill: '#B5654A' }, bw);
      E('circle', { cx: ex, cy: ey, r: 60.5, fill: '#5E4520' }, cw); E('circle', { cx: ex, cy: ey, r: 59, fill: 'url(#caBrass)' }, cw);
      E('circle', { cx: ex, cy: ey, r: 52.5, fill: 'url(#caEnamel)', stroke: '#8E6E3C', 'stroke-width': .7 }, cw);
      var ek = '';
      for (i = 0; i < 60; i++) { a = i * 6 * RAD; var e0 = i % 5 ? 48 : 45.5; ek += 'M' + (ex + e0 * Math.sin(a)).toFixed(2) + ' ' + (ey - e0 * Math.cos(a)).toFixed(2) + 'L' + (ex + 50 * Math.sin(a)).toFixed(2) + ' ' + (ey - 50 * Math.cos(a)).toFixed(2); }
      E('path', { d: ek, stroke: '#2A2118', 'stroke-width': .7, fill: 'none' }, cw);
      ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach(function (rm, n) { var ra = n * 30 * RAD, et = E('text', { x: (ex + 37.5 * Math.sin(ra)).toFixed(2), y: (ey - 37.5 * Math.cos(ra)).toFixed(2), 'class': 'ca-en' + (n % 3 ? '' : ' k') }, cw); et.textContent = rm; });
      E('circle', { cx: ex, cy: ey + 21, r: 10.5, fill: 'none', stroke: '#8E6E3C', 'stroke-width': .6 }, cw);
      var cwS = E('line', { x1: ex, y1: ey + 23, x2: ex, y2: ey + 12.5, stroke: '#B5654A', 'stroke-width': .9, 'stroke-linecap': 'round' }, cw);
      var cwH = E('path', { d: 'M' + ex + ' ' + (ey + 7) + 'L' + (ex - 3) + ' ' + ey + 'L' + ex + ' ' + (ey - 27) + 'L' + (ex + 3) + ' ' + ey + 'Z', fill: '#24356E', stroke: '#101A3C', 'stroke-width': .4 }, cw);
      var cwM = E('path', { d: 'M' + ex + ' ' + (ey + 9) + 'L' + (ex - 2.1) + ' ' + ey + 'L' + ex + ' ' + (ey - 42) + 'L' + (ex + 2.1) + ' ' + ey + 'Z', fill: '#24356E', stroke: '#101A3C', 'stroke-width': .4 }, cw);
      E('circle', { cx: ex, cy: ey, r: 3.4, fill: 'url(#caBrass)', stroke: '#5E4520', 'stroke-width': .5 }, cw);
      // 昨日時間：奶油色外殼上的翻頁數字
      grad('caFlapG', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#45423D'], ['.5', '#2C2A27'], ['.5', '#242220'], ['1', '#35322E']]);
      var yd = E('g', { 'class': 'ca-cp ca-cp-yesterday' }, g), YD = [];
      E('rect', { x: 17, y: 11, width: 356, height: 330, rx: 23, fill: 'none', stroke: '#B9AE98', 'stroke-width': .9 }, yd);
      E('rect', { x: 22, y: 16, width: 346, height: 320, rx: 19, fill: 'none', stroke: '#B9AE98', 'stroke-width': .5, 'stroke-dasharray': '1 3.4', 'stroke-linecap': 'round' }, yd);
      E('rect', { x: 62, y: 190, width: 266, height: 92, rx: 12, fill: '#E7DFCE', stroke: '#C9BEA6', 'stroke-width': .8 }, yd);
      [102, 160, 230, 288].forEach(function (fx) {
        var fc = E('g', { transform: 'translate(' + fx + ' 236)' }, yd);
        E('rect', { x: -26, y: -38, width: 52, height: 76, rx: 7, fill: 'url(#caFlapG)', stroke: '#171614', 'stroke-width': .8 }, fc);
        var ft = E('text', { x: 0, y: 2, 'class': 'ca-fd' }, fc);
        E('line', { x1: -26, y1: 0, x2: 26, y2: 0, stroke: '#0F0E0D', 'stroke-width': 1.6 }, fc); E('line', { x1: -26, y1: 1.2, x2: 26, y2: 1.2, stroke: '#5A564F', 'stroke-width': .5 }, fc);
        E('rect', { x: -28.5, y: -5, width: 3.4, height: 10, rx: 1.2, fill: '#8C8577' }, fc); E('rect', { x: 25.1, y: -5, width: 3.4, height: 10, rx: 1.2, fill: '#8C8577' }, fc);
        YD.push(ft);
      });
      E('circle', { cx: 195, cy: 224, r: 3.2, fill: '#2C2A27' }, yd); E('circle', { cx: 195, cy: 248, r: 3.2, fill: '#2C2A27' }, yd);
      // 霓虹時域：藍黑面板、全息數字、掃描光
      grad('caNbarG', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#56D6FF', 0], ['.5', '#9EF0FF', .22], ['1', '#56D6FF', 0]]);
      var ne = E('g', { 'class': 'ca-cp ca-cp-neon' }, g), NE = [], grid = '';
      for (i = -5; i <= 5; i++) grid += 'M195 298L' + (195 + i * 62) + ' 352';
      [306, 316, 330, 348].forEach(function (gy) { grid += 'M0 ' + gy + 'H390'; });
      E('path', { d: grid, stroke: '#6E7BFF', 'stroke-width': .7, 'stroke-opacity': .45, fill: 'none' }, ne);
      E('rect', { x: 20, y: 166, width: 350, height: 130, rx: 12, fill: '#050916', 'fill-opacity': .84, stroke: '#56D6FF', 'stroke-opacity': .45, 'stroke-width': .8 }, ne);
      E('path', { d: 'M20 186V178a12 12 0 0 1 12-12h10M348 166h10a12 12 0 0 1 12 12v8M370 276v8a12 12 0 0 1-12 12h-10M42 296h-10a12 12 0 0 1-12-12v-8', fill: 'none', stroke: '#C8F8FF', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, ne);
      var nt1 = E('text', { x: 34, y: 185, 'class': 'ca-nm', style: 'text-anchor:start' }, ne); nt1.textContent = 'SYS.TIME';
      var nt2 = E('text', { x: 356, y: 185, 'class': 'ca-nm', style: 'text-anchor:end' }, ne); nt2.textContent = 'NEON // 2049';
      var holo = E('g', { 'class': 'holo' }, ne);
      [['#FF5BD0', -2, .6, 0], ['#5B7CFF', 2, .6, 0], ['#C8F8FF', 0, 1, 1]].forEach(function (q) {
        var tn = E('text', { x: 195 + q[1], y: 250, 'class': 'ca-nd', fill: q[0], 'fill-opacity': q[3] ? .2 : q[2], stroke: q[3] ? q[0] : 'none', 'stroke-width': q[3] ? 1 : 0, style: q[3] ? '' : 'mix-blend-mode:screen' }, holo); NE.push(tn);
      });
      E('rect', { x: 34, y: 262, width: 322, height: 2.4, rx: 1.2, fill: '#56D6FF', 'fill-opacity': .18 }, ne);
      var neBar = E('rect', { x: 34, y: 262, width: 0, height: 2.4, rx: 1.2, fill: '#9EF0FF' }, ne);
      E('rect', { x: 21, y: 167, width: 348, height: 20, fill: 'url(#caNbarG)', 'class': 'ca-nbar' }, ne);
      // 深海時鐘：從上面灑下來的光、一隻會呼吸的透明水母罩著時間
      grad('caRay', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#A8F0E0', .2], ['1', '#A8F0E0', 0]]);
      grad('caJel', 'radialGradient', { cx: '.5', cy: '.2', r: '.9' }, [['0', '#F2FFFD', .34], ['.5', '#A8F0E0', .14], ['1', '#74C9CB', .05]]);
      var oc = E('g', { 'class': 'ca-cp ca-cp-ocean' }, g);
      [[96, 150, 40, 110], [178, 222, 150, 236], [250, 300, 300, 372]].forEach(function (q, n) { E('path', { d: 'M' + q[0] + ' 0H' + q[1] + 'L' + q[3] + ' 352H' + q[2] + 'Z', fill: 'url(#caRay)', 'class': 'ca-ray', style: 'animation-delay:-' + n * 3 + 's' }, oc); });
      var jel = E('g', { 'class': 'ca-jel' }, oc), sc = 'M96 262C96 132 294 132 294 262';
      for (i = 0; i < 7; i++) sc += 'Q' + (279.86 - i * 28.286).toFixed(1) + ' 277 ' + (265.71 - i * 28.286).toFixed(1) + ' 262';
      E('path', { d: sc + 'Z', fill: 'url(#caJel)', stroke: '#C9FBF2', 'stroke-width': 1, 'stroke-opacity': .8 }, jel);
      E('path', { d: 'M124 262C128 190 158 168 195 165M266 262C262 190 232 168 195 165M160 262C164 204 178 174 195 165M230 262C226 204 212 174 195 165', fill: 'none', stroke: '#C9FBF2', 'stroke-width': .5, 'stroke-opacity': .3 }, jel);
      E('path', { d: 'M116 226C122 186 150 170 176 166', fill: 'none', stroke: '#fff', 'stroke-width': 2.6, 'stroke-opacity': .3, 'stroke-linecap': 'round' }, jel);
      for (i = 0; i < 6; i++) { var tx0 = 110 + i * 34; E('path', { d: 'M' + tx0 + ' 270q-8 14 0 28t0 28t0 26', fill: 'none', stroke: '#A8F0E0', 'stroke-width': .8, 'stroke-opacity': .42, 'stroke-linecap': 'round', 'class': 'ca-ten', style: 'animation-delay:-' + (i * 0.8) + 's' }, oc); }
      // 薔薇夜宴：黑琺瑯牌、雕花金邊、暗紅薔薇
      grad('caEnB', 'linearGradient', { x1: 0, y1: 0, x2: .3, y2: 1 }, [['0', '#2A141B'], ['.35', '#0D0609'], ['1', '#1A0A10']]);
      grad('caGoldL', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#F3DDA6'], ['.4', '#A9824C'], ['.7', '#EBCF94'], ['1', '#8E6E3C']]);
      var ro = E('g', { 'class': 'ca-cp ca-cp-rose' }, g), PL = function (ins, r) { var x0 = 50 + ins, x1 = 340 - ins, y0 = 164 + ins, y1 = 300 - ins; return 'M' + (x0 + r) + ' ' + y0 + 'H' + (x1 - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + x1 + ' ' + (y0 + r) + 'V' + (y1 - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + (x1 - r) + ' ' + y1 + 'H' + (x0 + r) + 'A' + r + ' ' + r + ' 0 0 0 ' + x0 + ' ' + (y1 - r) + 'V' + (y0 + r) + 'A' + r + ' ' + r + ' 0 0 0 ' + (x0 + r) + ' ' + y0 + 'Z'; };
      E('path', { d: PL(0, 18), fill: 'url(#caEnB)', stroke: 'url(#caGoldL)', 'stroke-width': 1.8 }, ro);
      E('path', { d: PL(6, 13), fill: 'none', stroke: '#CBA56E', 'stroke-width': .6, 'stroke-opacity': .8 }, ro);
      E('path', { d: 'M70 176C120 168 180 170 250 186', fill: 'none', stroke: '#fff', 'stroke-width': 9, 'stroke-opacity': .045, 'stroke-linecap': 'round' }, ro);
      var fil = 'M195 158c-8 0-10 6-18 6c-7 0-9-5-16-5c-6 0-8 4-8 4M195 158c8 0 10 6 18 6c7 0 9-5 16-5c6 0 8 4 8 4M191 158l4-5 4 5-4 5z';
      E('path', { d: fil, fill: 'none', stroke: 'url(#caGoldL)', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, ro);
      E('path', { d: fil, transform: 'translate(0 464) scale(1 -1)', fill: 'none', stroke: 'url(#caGoldL)', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, ro);
      function mkRose(x, y, r) {
        var rg = E('g', { transform: 'translate(' + x + ' ' + y + ')' }, ro), n2;
        E('path', { d: 'M' + (-r * .4) + ' ' + (r * .7) + 'q' + (-r * 1.2) + ' ' + (r * .1) + ' ' + (-r * 1.5) + ' ' + (r * .9) + 'q' + (r * 1.2) + ' ' + (r * .2) + ' ' + (r * 1.5) + ' ' + (-r * .9) + 'Z', fill: '#1B2A21', stroke: '#CBA56E', 'stroke-width': .5 }, rg);
        E('path', { d: 'M' + (r * .4) + ' ' + (r * .7) + 'q' + (r * 1.1) + ' ' + (r * .3) + ' ' + (r * 1.3) + ' ' + (r * 1.1) + 'q' + (-r * 1.1) + ' ' + 0 + ' ' + (-r * 1.3) + ' ' + (-r * 1.1) + 'Z', fill: '#1B2A21', stroke: '#CBA56E', 'stroke-width': .5 }, rg);
        for (n2 = 0; n2 < 5; n2++) { var pa = (n2 * 72 - 90) * RAD; E('circle', { cx: (r * .52 * Math.cos(pa)).toFixed(1), cy: (r * .52 * Math.sin(pa)).toFixed(1), r: (r * .62).toFixed(1), fill: '#5A1222', stroke: '#2E0810', 'stroke-width': .6 }, rg); }
        for (n2 = 0; n2 < 5; n2++) { var pb = (n2 * 72 - 54) * RAD; E('circle', { cx: (r * .3 * Math.cos(pb)).toFixed(1), cy: (r * .3 * Math.sin(pb)).toFixed(1), r: (r * .46).toFixed(1), fill: '#8A2037', stroke: '#3A0B16', 'stroke-width': .5 }, rg); }
        E('circle', { r: (r * .34).toFixed(1), fill: '#B4384F', stroke: '#4A0E1B', 'stroke-width': .5 }, rg);
        E('path', { d: 'M0 0c' + (r * .12) + ' 0 ' + (r * .16) + ' ' + (r * .12) + ' ' + (r * .08) + ' ' + (r * .2) + 'c' + (-r * .12) + ' ' + (r * .12) + ' ' + (-r * .32) + ' 0 ' + (-r * .28) + ' ' + (-r * .2), fill: 'none', stroke: '#E7A6AE', 'stroke-width': .6, 'stroke-linecap': 'round' }, rg);
      }
      mkRose(66, 296, 19); mkRose(326, 170, 15); mkRose(102, 310, 9); mkRose(300, 158, 8);
      // 中央固定的光學玻璃指針
      var ptr = E('g', { 'class': 'ca-ptr' }, g);
      E('rect', { x: CX - 13, y: 17, width: 26, height: 136, rx: 13, fill: 'none', stroke: 'url(#caIri)', 'stroke-width': 1.6, 'class': 'ca-iri' }, ptr);
      E('rect', { x: CX - 12, y: 18, width: 24, height: 134, rx: 12, fill: 'url(#caGlass)', stroke: '#ECF1F8', 'stroke-opacity': .42, 'stroke-width': .8, 'class': 'ca-glass' }, ptr);
      E('path', { d: 'M' + (CX - 8) + ' 30Q' + (CX - 9) + ' 80 ' + (CX - 8) + ' 138', fill: 'none', stroke: '#fff', 'stroke-opacity': .22, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, ptr);
      E('line', { x1: CX, y1: 24, x2: CX, y2: 146, stroke: '#F4F7FF', 'stroke-width': 1.25, 'stroke-linecap': 'round', style: 'filter:drop-shadow(0 0 3px rgba(236,241,248,.9))' }, ptr);
      E('path', { d: 'M' + CX + ' 8l4 5.5-4 5.5-4-5.5z', fill: '#D1B991' }, ptr);
      E('circle', { cx: CX, cy: 158, r: 2.2, fill: 'none', stroke: '#D1B991', 'stroke-width': .9 }, ptr);
      // 中央讀數
      var say = E('text', { x: CX, y: 190, 'class': 'ca-say' }, g);
      var dig = E('text', { x: CX, y: 252, 'class': 'ca-dig' }, g), dMain = E('tspan', {}, dig), dSec = E('tspan', { 'class': 'ca-sec', dx: 6 }, dig);
      var date = E('text', { x: CX, y: 284, 'class': 'ca-date ca-fadeable' }, g);
      var sub = E('text', { x: CX, y: 310, 'class': 'ca-sub ca-fadeable' }, g), tip = E('text', { x: CX - 32, y: 328, 'class': 'ca-tip ca-fadeable', style: 'text-anchor:end' }, g), tip2 = E('text', { x: CX + 32, y: 328, 'class': 'ca-tip ca-fadeable', style: 'text-anchor:start' }, g);
      // ── 懷錶：掛在鐘盤中間的小懷錶，點一下放大、掀蓋；裡面是五格相片繞著一只會走的小錶 ──
      var cg = E('radialGradient', { id: 'caCream', cx: LX, cy: LY - 30, r: LR * 1.25, gradientUnits: 'userSpaceOnUse' }, defs);
      E('stop', { offset: '0', 'stop-color': '#FFFDF8' }, cg); E('stop', { offset: '.6', 'stop-color': '#F5EEE1' }, cg); E('stop', { offset: '1', 'stop-color': '#E4D8C4' }, cg);
      E('rect', { x: -17, y: -21, width: 34, height: 34, rx: 1.6 }, E('clipPath', { id: 'caPol' }, defs));
      var pw = doc.createElement('div'); pw.className = 'wos-pw';
      pw.innerHTML = '<div class="pw-spin"><div class="pw-tilt"><i class="pw-bow"></i><i class="pw-hinge"></i><div class="pw-case"></div>' +
        '<div class="pw-lid"><div class="pw-out"><b></b></div><div class="pw-in"><span>time,<br>kept warm</span></div></div></div></div>';
      svg.parentElement.appendChild(pw);
      var fsvg = E('svg', { viewBox: (LX - LR) + ' ' + (LY - LR) + ' ' + LR * 2 + ' ' + LR * 2, 'class': 'pw-face' });
      pw.querySelector('.pw-case').appendChild(fsvg);
      var lk = E('g', { 'class': 'wos-dial' }, fsvg);   // 沿用鐘盤的字體樣式
      E('circle', { cx: LX, cy: LY, r: LR, fill: 'url(#caCream)' }, lk);
      E('circle', { cx: LX, cy: LY, r: LR - 5.5, fill: 'none', stroke: '#BFA87C', 'stroke-opacity': .7, 'stroke-width': .7, 'stroke-dasharray': '1.2 4.2', 'stroke-linecap': 'round' }, lk);
      E('circle', { cx: LX, cy: LY, r: ORB, fill: 'none', stroke: '#CDBB98', 'stroke-opacity': .5, 'stroke-width': .5 }, lk);
      var wheel = E('g', {}, lk), slots = [];
      for (i = 0; i < 5; i++) slots.push(E('g', { 'class': 'ca-pol' }, wheel));
      // 中心的小錶：十二個刻點＋時針分針，跟著外圈撥到的時間走
      E('circle', { cx: LX, cy: LY, r: 24, fill: '#FFFDF8', stroke: '#C9A66B', 'stroke-width': 1.4 }, lk);
      E('circle', { cx: LX, cy: LY, r: 20.6, fill: 'none', stroke: '#E2D3B2', 'stroke-width': .5 }, lk);
      var hk = '';
      for (i = 0; i < 12; i++) { a = i * 30 * RAD; var q0 = i % 3 ? 18.2 : 16.4; hk += 'M' + (LX + q0 * Math.sin(a)).toFixed(2) + ' ' + (LY - q0 * Math.cos(a)).toFixed(2) + 'L' + (LX + 19.6 * Math.sin(a)).toFixed(2) + ' ' + (LY - 19.6 * Math.cos(a)).toFixed(2); }
      E('path', { d: hk, stroke: '#8E7B5A', 'stroke-width': .8, 'stroke-linecap': 'round', fill: 'none' }, lk);
      var hubH = E('path', { d: 'M' + LX + ' ' + (LY + 3) + 'L' + (LX - 1.3) + ' ' + LY + 'L' + LX + ' ' + (LY - 10.5) + 'L' + (LX + 1.3) + ' ' + LY + 'Z', fill: '#2A2F45' }, lk);
      var hubM = E('path', { d: 'M' + LX + ' ' + (LY + 4) + 'L' + (LX - .9) + ' ' + LY + 'L' + LX + ' ' + (LY - 16) + 'L' + (LX + .9) + ' ' + LY + 'Z', fill: '#2A2F45' }, lk);
      E('circle', { cx: LX, cy: LY, r: 1.7, fill: '#C9A66B' }, lk);
      var shopb = E('g', { 'class': 'ca-shopb', transform: 'translate(364 20)' }, g);   // 右上角：進時鐘設計工坊
      E('circle', { r: 13, fill: '#202936', 'fill-opacity': .7, stroke: '#A7B8D0', 'stroke-opacity': .4, 'stroke-width': .8 }, shopb);
      E('path', { d: 'M0-6.5l1.6 4.2 4.4.3-3.4 2.8 1.1 4.3L0 2.7l-3.7 2.4 1.1-4.3-3.4-2.8 4.4-.3z', fill: 'none', stroke: '#D1B991', 'stroke-width': 1, 'stroke-linejoin': 'round' }, shopb);
      var hit = E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'transparent' }, g);
      // 事件卡片
      var card = E('g', { 'class': 'ca-card' }, g);
      E('rect', { x: 36, y: 274, width: 318, height: 66, rx: 18, fill: '#202936', 'fill-opacity': .92, stroke: '#A7B8D0', 'stroke-opacity': .3, 'stroke-width': .8 }, card);
      E('path', { d: 'M54 274.4h60', stroke: '#D1B991', 'stroke-width': 1, 'stroke-opacity': .8 }, card);
      var cIcon = E('g', { transform: 'translate(62 307)' }, card);
      var c1 = E('text', { x: 86, y: 297, 'class': 't1' }, card), c2 = E('text', { x: 86, y: 319, 'class': 't2' }, card), c3 = E('text', { x: 338, y: 298, 'class': 't3' }, card);
      E('path', { d: 'M334 317l5 4-5 4', fill: 'none', stroke: '#A7B8D0', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'class': 'ca-go' }, card);
      // 回到現在
      var pill = E('g', { 'class': 'ca-pill' }, g);
      E('rect', { x: 14, y: 6, width: 92, height: 26, rx: 13, fill: '#202936', 'fill-opacity': .9, stroke: '#D1B991', 'stroke-opacity': .55, 'stroke-width': .8 }, pill);
      E('path', { d: 'M27 19a5 5 0 1 0 1.6-3.7M27 12.6v3h3', fill: 'none', stroke: '#D1B991', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, pill);
      var pillT = E('text', { x: 68, y: 23 }, pill);
      D = { svg: svg, g: g, gH: gH, gEv: gEv, gM: gM, gears: GS, say: say, dMain: dMain, dSec: dSec, date: date, sub: sub, hit: hit, card: card, cIcon: cIcon, c1: c1, c2: c2, c3: c3, pill: pill, pillT: pillT, tip: tip, tip2: tip2, marks: [], nowMark: null, slots: slots, hubH: hubH, hubM: hubM, pw: pw, tilt: pw.querySelector('.pw-tilt'), sky: [sk0, sk1], cwH: cwH, cwM: cwM, cwS: cwS, yd: YD, ne: NE, neBar: neBar };
      tokens(g);
      Array.prototype.forEach.call(gw.childNodes, function (x) { x.style.setProperty('stop-color', 'var(--c-glow,#A7B8D0)'); });
      Array.prototype.forEach.call(dgr.childNodes, function (x, n) { x.style.setProperty('stop-color', 'var(--c-d' + (n + 1) + ')'); });
      applyLook();
      for (i = 0; i < 5; i++) drawSlot(i);
      placeWheel(); if (LK.open) { g.classList.add('locket'); pw.classList.add('open'); }
      wire(D); lastKey = ''; evSig = '';
    }

    // ── 主題與時段光影：六款時鐘主題（色票＋各自的小裝飾），長按鐘盤或點右上角進工坊切換 ──
    var THEMES = [
      { id: 'liquid', zh: '液態時序', en: 'LIQUID TIME', sw: ['#A7B8D0', '#ECF1F8', '#10151E'] },
      { id: 'clockwork', zh: '古董機芯', en: 'CLOCKWORK', sw: ['#C9A26A', '#F6E9CC', '#2A2118'] },
      { id: 'yesterday', zh: '昨日時間', en: 'YESTERDAY', sw: ['#B5654A', '#3A3832', '#F4EEE1'] },
      { id: 'neon', zh: '霓虹時域', en: 'NEON TIME', sw: ['#56D6FF', '#B48CFF', '#070B1A'] },
      { id: 'ocean', zh: '深海時鐘', en: 'OCEAN TIME', sw: ['#74C9CB', '#A8F0E0', '#0A2530'] },
      { id: 'rose', zh: '薔薇夜宴', en: 'ROSE NOCTURNE', sw: ['#BE8D92', '#CBA56E', '#1A0E12'] }
    ];
    var LOOK = { theme: 'liquid', scene: true, d3: true }, LKEY = 'warmth.clock.look.v1', C3 = window.WarmthClock3D || null, C3T = { tx: 0, ty: 0, cx: 0, cy: 0 };
    try { var lv = JSON.parse(localStorage.getItem(LKEY) || 'null'); if (lv && typeof lv === 'object') { if (THEMES.some(function (t) { return t.id === lv.theme; })) LOOK.theme = lv.theme; LOOK.scene = lv.scene !== false; LOOK.d3 = lv.d3 !== false; } } catch (e) { /* 略過 */ }
    function saveLook() { try { localStorage.setItem(LKEY, JSON.stringify(LOOK)); } catch (e) { /* 略過 */ } }
    function applyLook() {
      if (!D) return;
      THEMES.forEach(function (t) { D.svg.classList.toggle('th-' + t.id, t.id === LOOK.theme); });
      var on3 = !!(C3 && LOOK.d3);   // 立體：每款主題是一只不同的鐘；關掉就用平面版（省電、舊手機）
      D.svg.classList.toggle('c3on', on3);
      if (C3) { if (on3) { C3.mount(D.svg.parentElement); C3.theme(LOOK.theme); } C3.show(on3 && !LK.open); }
      lastSky = -1; lastKey = ''; kick();
    }
    var TOK = { '#ECF1F8': 'ink', '#A7B8D0': 'line', '#D1B991': 'gold', '#9694B5': 'lav', '#202936': 'board', '#F4F7FF': 'hi' };
    function tokens(rootEl) {   // 把畫的時候寫死的顏色換成主題變數，主題一換整個鐘盤跟著換
      var all = rootEl.querySelectorAll('*');
      for (var i = 0; i < all.length; i++) {
        var el = all[i]; if (el.closest('mask')) continue;
        for (var j = 0; j < 3; j++) { var at = ['fill', 'stroke', 'stop-color'][j], v = el.getAttribute(at), k = v && TOK[v.toUpperCase()]; if (k) el.style.setProperty(at, 'var(--c-' + k + ',' + v + ')'); }
      }
    }
    // 一天的光：清晨的粉橘、白天的清藍、午後的暖光、黃昏的橘紫、夜裡的深藍（上、下兩個顏色，照時間補間）
    var SKY = [[0, [18, 24, 70, 0], [18, 24, 70, 0]], [4.5, [44, 44, 116, .1], [96, 64, 124, .1]], [6, [255, 170, 160, .26], [255, 214, 160, .22]], [8, [150, 200, 255, .2], [255, 236, 200, .12]],
      [12, [140, 200, 255, .2], [200, 230, 255, .1]], [15, [255, 220, 160, .2], [255, 236, 190, .1]], [17.5, [255, 140, 90, .3], [150, 100, 200, .26]], [19.5, [70, 70, 170, .18], [40, 50, 130, .12]], [22, [24, 30, 90, .06], [18, 24, 70, .03]], [24, [18, 24, 70, 0], [18, 24, 70, 0]]];
    var lastSky = -1;
    function sky(hours) {
      if (!D || !D.sky) return;
      var on = LOOK.scene && LOOK.theme !== 'yesterday' && LOOK.theme !== 'neon', key = on ? Math.round(hours * 30) : -2;
      if (key === lastSky) return;
      lastSky = key;
      if (!on) { D.sky[0].setAttribute('stop-opacity', 0); D.sky[1].setAttribute('stop-opacity', 0); return; }
      var i = 0; while (i < SKY.length - 2 && hours >= SKY[i + 1][0]) i++;
      var a = SKY[i], b = SKY[i + 1], u = (hours - a[0]) / (b[0] - a[0]);
      for (var s = 0; s < 2; s++) {
        var c0 = a[s + 1], c1 = b[s + 1], m = function (n) { return c0[n] + (c1[n] - c0[n]) * u; };
        D.sky[s].setAttribute('stop-color', 'rgb(' + Math.round(m(0)) + ',' + Math.round(m(1)) + ',' + Math.round(m(2)) + ')');
        D.sky[s].setAttribute('stop-opacity', m(3).toFixed(3));
      }
    }
    function openShop() {   // 時鐘設計工坊：選主題、開關時段光影
      var old = doc.getElementById('wos-ck-shop'); if (old) { old.remove(); return; }
      var v = doc.createElement('div'); v.id = 'wos-ck-shop';
      function html() {
        return '<div class="sh"><i class="grip"></i><h3>' + T('clock.shop', '時鐘設計工坊') + '<small>CLOCK ATELIER</small></h3><div class="gr">' +
          THEMES.map(function (t) { return '<button type="button" data-th="' + t.id + '" class="' + (t.id === LOOK.theme ? 'on' : '') + '"><span class="sw" style="background:radial-gradient(circle at 34% 30%,' + t.sw[1] + ',' + t.sw[0] + ' 46%,' + t.sw[2] + ' 100%)"></span><b>' + T('clock.th.' + t.id, t.zh) + '</b><small>' + t.en + '</small></button>'; }).join('') +
          '</div><button type="button" class="tg' + (LOOK.scene ? ' on' : '') + '" data-scene="1"><span><b>' + T('clock.scene', '時段光影') + '</b><small>' + T('clock.scene.sub', '清晨、午後、黃昏、夜色——鐘盤的光跟著時間變') + '</small></span><i></i></button>' +
          (C3 ? '<button type="button" class="tg' + (LOOK.d3 ? ' on' : '') + '" data-d3="1"><span><b>' + T('clock.d3', '立體時鐘') + '</b><small>' + T('clock.d3.sub', '每款主題是一只不同的立體鐘；關掉改用平面版，比較省電') + '</small></span><i></i></button>' : '') +
          '<button type="button" class="ok" data-close="1">' + T('common.done', '完成') + '</button></div>';
      }
      v.innerHTML = html();
      v.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('button') : null;
        if (e.target === v || (t && t.getAttribute('data-close'))) { v.remove(); return; }
        if (!t) return;
        if (t.getAttribute('data-th')) { LOOK.theme = t.getAttribute('data-th'); saveLook(); applyLook(); v.innerHTML = html(); try { navigator.vibrate && navigator.vibrate(5); } catch (er) { /* 略過 */ } }
        else if (t.getAttribute('data-scene')) { LOOK.scene = !LOOK.scene; saveLook(); applyLook(); v.innerHTML = html(); }
        else if (t.getAttribute('data-d3')) { LOOK.d3 = !LOOK.d3; saveLook(); applyLook(); v.innerHTML = html(); }
      });
      doc.body.appendChild(v);
    }

    // ── 相片盤：五格相片存在這台裝置；左右拖＝轉盤，點空格＝放照片，點最上面那張＝放大看 ──
    var LX = 195, LY = 244, LR = 104, ORB = 62, PKEY = 'warmth.clock.photos.v1', TILT = [-5, 3.5, -2.5, 6, -4];
    var LK = { open: false, phi: 0, v: 0, mode: 'idle', target: 0, photos: [null, null, null, null, null], top: -1, tx: 0, ty: 0, cx: 0, cy: 0 };   // tx/ty：手指按著時錶身傾斜的目標角度
    try { var pv = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (Array.isArray(pv)) for (var pi = 0; pi < 5; pi++) LK.photos[pi] = pv[pi] && pv[pi].src ? pv[pi] : null; } catch (e) { /* 略過 */ }
    function savePhotos() { try { localStorage.setItem(PKEY, JSON.stringify(LK.photos)); return true; } catch (e) { try { W.toast(T('clock.photo.full', '這台裝置的空間不夠存這張照片')); } catch (er) { /* 略過 */ } return false; } }
    function drawSlot(i) {
      var s = D.slots[i], p = LK.photos[i];
      while (s.firstChild) s.removeChild(s.firstChild);
      E('rect', { x: -21, y: -25, width: 42, height: 52, rx: 2.6, fill: '#FFFFFF', stroke: '#E9E1D2', 'stroke-width': .5 }, s);
      if (p) {
        E('image', { x: -17, y: -21, width: 34, height: 34, href: p.src, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#caPol)' }, s);
        var dt = new Date(p.t || Date.now()), cap = E('text', { x: 0, y: 21, 'class': 'ca-cap' }, s); cap.textContent = (dt.getMonth() + 1) + '.' + pad(dt.getDate());
      } else {
        E('rect', { x: -17, y: -21, width: 34, height: 34, rx: 1.6, fill: '#F3ECDF', stroke: '#D9CCB2', 'stroke-width': .6, 'stroke-dasharray': '2 2' }, s);
        E('path', { d: 'M0-9.5v11M-5.5-4h11', stroke: '#B9A57E', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, s);
        var ad = E('text', { x: 0, y: 21, 'class': 'ca-cap' }, s); ad.textContent = 'add';
      }
    }
    function placeWheel() {
      if (!D) return;
      var top = 0, best = -2;
      for (var i = 0; i < 5; i++) {
        var A = (i * 72 + LK.phi) * RAD, c = Math.max(0, Math.cos(A)), k = c * c * c, sc = 1 + .36 * k;
        D.slots[i].setAttribute('transform', 'translate(' + (LX + ORB * Math.sin(A)).toFixed(2) + ' ' + (LY - ORB * Math.cos(A)).toFixed(2) + ') rotate(' + (TILT[i] * (1 - k)).toFixed(2) + ') scale(' + sc.toFixed(3) + ')');
        if (Math.cos(A) > best) { best = Math.cos(A); top = i; }
      }
      if (top !== LK.top) { LK.top = top; D.slots[top].parentNode.appendChild(D.slots[top]); }   // 最上面那張疊在最前
    }
    function setLocket(on) {
      if (!D || LK.open === on) return;
      LK.open = on; D.g.classList.toggle('locket', on);
      D.pw.classList.toggle('closing', !on); D.pw.classList.toggle('open', on); if (!on) D.pw.classList.remove('spin');
      if (C3) C3.show(!on && LOOK.d3 && D.svg.classList.contains('c3on'));
      if (on && !still()) { D.pw.classList.remove('spin'); void D.pw.offsetWidth; D.pw.classList.add('spin'); }   // 放大時整只錶轉一圈
      if (on) { LK.phi = still() ? 0 : -150; LK.target = 0; LK.v = 0; LK.mode = 'spring'; }   // 掀蓋後相片轉著落定
      LK.tx = 0; LK.ty = 0;
      try { navigator.vibrate && navigator.vibrate(6); } catch (e) { /* 略過 */ }
      lastKey = ''; kick();
    }
    function still() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    function turnTo(i) { var d = -(i * 72 + LK.phi); d = ((d + 180) % 360 + 360) % 360 - 180; LK.target = LK.phi + d; LK.mode = 'spring'; kick(); }
    var picker = null;
    function pick(i) {
      if (!picker) { picker = doc.createElement('input'); picker.type = 'file'; picker.accept = 'image/*'; picker.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; doc.body.appendChild(picker); }
      picker.value = '';
      picker.onchange = function () {
        var f = picker.files && picker.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          var im = new Image();
          im.onload = function () {   // 裁成正方形、縮到 360px 再存，五張加起來也不佔空間
            var S = 360, cv = doc.createElement('canvas'), m = Math.min(im.naturalWidth, im.naturalHeight); cv.width = S; cv.height = S;
            cv.getContext('2d').drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, 0, 0, S, S);
            var old = LK.photos[i]; LK.photos[i] = { src: cv.toDataURL('image/jpeg', .84), t: Date.now() };
            if (!savePhotos()) LK.photos[i] = old;
            drawSlot(i); placeWheel(); turnTo(i);
          };
          im.onerror = function () { try { W.toast(T('clock.photo.bad', '這張照片打不開')); } catch (er) { /* 略過 */ } };
          im.src = rd.result;
        };
        rd.readAsDataURL(f);
      };
      picker.click();
    }
    function view(i) {   // 放大看：一張拍立得，可以換或拿掉
      var p = LK.photos[i]; if (!p) return;
      var old = doc.getElementById('wos-lk-view'); if (old) old.remove();
      var v = doc.createElement('div'), dt = new Date(p.t || Date.now()); v.id = 'wos-lk-view';
      v.innerHTML = '<div class="pol"><img alt=""><div class="cap"></div></div><div class="bt"><button data-a="change"></button><button data-a="remove"></button><button data-a="close"></button></div>';
      v.querySelector('img').src = p.src;
      v.querySelector('.cap').textContent = dt.getFullYear() + '.' + pad(dt.getMonth() + 1) + '.' + pad(dt.getDate());
      var bs = v.querySelectorAll('button'); bs[0].textContent = T('clock.photo.change', '換一張'); bs[1].textContent = T('clock.photo.remove', '拿掉'); bs[2].textContent = T('clock.photo.close', '收起來');
      v.addEventListener('click', function (e) {
        var a = e.target.getAttribute && e.target.getAttribute('data-a');
        if (a === 'change') { v.remove(); pick(i); return; }
        if (a === 'remove') { LK.photos[i] = null; savePhotos(); drawSlot(i); placeWheel(); v.remove(); return; }
        if (a === 'close' || e.target === v) v.remove();
      });
      doc.body.appendChild(v);
    }
    function tapLocket(x, y) {
      var dx = x - LX, dy = y - LY;
      if (dx * dx + dy * dy < 25 * 25) { setLocket(false); return; }   // 點中心的小錶：合起來
      var order = [LK.top, 0, 1, 2, 3, 4];
      for (var k = 0; k < order.length; k++) {
        var i = order[k]; if (i < 0) continue;
        var A = (i * 72 + LK.phi) * RAD, sx = LX + ORB * Math.sin(A), sy = LY - ORB * Math.cos(A), near = i === LK.top ? 34 : 26;
        if (Math.abs(x - sx) < near && Math.abs(y - sy) < near + 5) {
          if (!LK.photos[i]) { pick(i); return; }
          if (i === LK.top && Math.cos(A) > .93) view(i); else turnTo(i);
          return;
        }
      }
    }

    // ── 時間 ──
    var off = 0, vel = 0, mode = 'idle', target = 0, lastT = 0, idleAt = 0, skew = 0, lastKey = '', lastHour = -1, active = null;
    function P() { return Date.now() + off * 60000; }                          // 指針指到的時刻（絕對時間）
    function disp(ms) { return new Date(ms + skew * 1000); }                    // 換成畫面上的時間（新霓市）
    function todOf(d) { return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60000; }

    // ── 事件：鬧鐘（每天）＋收藏的聊天（那一刻）──
    var evs = [], evSig = '', evAt = 0;
    function readEvents() {
      var out = [], i;
      try { (inst && inst.state && inst.state.alarms || []).forEach(function (al) {
        if (!al || !al.on) return;
        // TA 設的寫 TA 的名字；只用鈴聲（sys）的不寫「鈴聲 會在這時候叫你」，只放標籤
        var who = al.ta ? { n: al.name || 'TA', line: '' } : (al.who !== 'sys' && inst.WHO && inst.WHO[al.who]) || null;
        out.push({ type: 'alarm', tod: al.h * 60 + al.m, label: al.label || '', who: who ? who.n : '', line: who ? who.line : '', id: 'a' + al.id });
      }); } catch (e) { /* 略過 */ }
      try { var fav = JSON.parse(localStorage.getItem('warmth.favorites.v1') || '[]'); if (Array.isArray(fav)) for (i = 0; i < fav.length && i < 60; i++) {
        var f = fav[i]; if (!f || !f.text || !f.at) continue;
        out.push({ type: 'fav', at: +f.at, tod: todOf(disp(+f.at)), who: f.from === 'me' ? T('fav.me', '我') : (f.charName || T('fav.char', 'TA')), text: String(f.text), id: 'f' + f.id });
      } } catch (e) { /* 略過 */ }
      return out;
    }
    function syncEvents() {
      if (!D) return;
      var list = readEvents(), sig = list.map(function (e) { return e.id + '@' + Math.round(e.tod); }).join(',') + '|' + lang();
      if (sig === evSig) return;
      evSig = sig; evs = list; lastKey = '';
      while (D.gEv.firstChild) D.gEv.removeChild(D.gEv.firstChild);
      evs.forEach(function (ev) {
        var m = E('g', { transform: 'rotate(' + (ev.tod / 4).toFixed(3) + ' ' + CX + ' ' + CY + ')' }, D.gEv), y = CY - 264;
        E('line', { x1: CX, y1: CY - R1, x2: CX, y2: y - 5.5, stroke: ev.type === 'fav' ? '#D1B991' : '#A7B8D0', 'stroke-width': .7, 'stroke-opacity': .7 }, m);
        if (ev.type === 'fav') E('path', { d: 'M' + CX + ' ' + (y - 5) + 'l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z', fill: '#D1B991' }, m);
        else { E('path', { d: 'M' + (CX - 3.6) + ' ' + (y + 2.6) + 'q0-6.4 3.6-6.4t3.6 6.4z', fill: 'none', stroke: '#ECF1F8', 'stroke-width': .9, 'stroke-linejoin': 'round' }, m); E('circle', { cx: CX, cy: y + 4.2, r: .9, fill: '#ECF1F8' }, m); }
        ev.el = m; tokens(m);
      });
      D.nowMark = E('g', { 'class': 'ca-now' }, D.gEv);
      E('circle', { cx: CX, cy: CY - 264, r: 3.2, fill: 'none', stroke: '#ECF1F8', 'stroke-width': 1 }, D.nowMark); E('circle', { cx: CX, cy: CY - 264, r: 1, fill: '#ECF1F8' }, D.nowMark);
    }
    function nearest(maxMin) {   // 指針附近最近的事件，回傳 { ev, d }（d＝事件比指針晚幾分鐘）
      var p = P(), tod = todOf(disp(p)), best = null;
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i], d;
        if (ev.type === 'fav') { d = (ev.at - p) / 60000; }
        else { d = ev.tod - tod; if (d > 720) d -= 1440; if (d < -720) d += 1440; }
        if (Math.abs(d) <= maxMin && (!best || Math.abs(d) < Math.abs(best.d))) best = { ev: ev, d: d };
      }
      return best;
    }

    // ── 文字 ──
    var CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    function han(n) { if (n < 10) return CN[n]; var t = Math.floor(n / 10), o = n % 10; return (t > 1 ? CN[t] : '') + '十' + (o ? CN[o] : ''); }
    function sayParts(h, m) {
      var l = lang(), am = h < 12, h12 = h % 12 || 12;
      if (l === 'en') return ['', ''];
      if (l === 'ko') return [am ? '오전 ' : '오후 ', h12 + '시' + (m ? ' ' + m + '분' : '') + '.'];
      if (l === 'ja') return [am ? '午前' : '午後', han(h12) + '時' + (m ? han(m) + '分' : '') + '。'];
      return [am ? '上午' : '下午', han(h12) + (l === 'zh-Hans' ? '点' : '點') + (m ? han(m) + '分' : '整') + '。'];
    }
    function offText(o) {
      var a = Math.round(Math.abs(o)), dd = Math.floor(a / 1440), h = Math.floor(a % 1440 / 60), m = a % 60, l = lang(), sg = o < 0 ? '−' : '+';
      if (l === 'en') return sg + (dd ? dd + ' d ' : '') + (h ? h + ' h ' : '') + m + ' min';
      if (l === 'ja') return sg + (dd ? dd + ' 日 ' : '') + (h ? h + ' 時間 ' : '') + m + ' 分';
      if (l === 'ko') return sg + (dd ? dd + '일 ' : '') + (h ? h + '시간 ' : '') + m + '분';
      return sg + (dd ? dd + ' 天 ' : '') + (h ? h + (l === 'zh-Hans' ? ' 小时 ' : ' 小時 ') : '') + m + ' 分';
    }
    function dateText(d) {
      var l = lang(), M = d.getMonth() + 1, Dd = d.getDate(), w = d.getDay();
      if (l === 'en') { try { return d.toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' }); } catch (e) { return M + '/' + Dd; } }
      if (l === 'ja') return M + ' 月 ' + Dd + ' 日（' + '日月火水木金土'.charAt(w) + '）';
      if (l === 'ko') return M + '월 ' + Dd + '일 ' + '일월화수목금토'.charAt(w) + '요일';
      return M + ' 月 ' + Dd + ' 日 星期' + '日一二三四五六'.charAt(w);
    }
    function clip(s, n) { s = String(s || '').replace(/\s+/g, ' '); var w = 0, out = ''; for (var i = 0; i < s.length; i++) { w += s.charCodeAt(i) > 255 ? 1 : .55; if (w > n) return out + '…'; out += s.charAt(i); } return out; }
    function cityLine(p) {
      var out = [];
      try { (inst.state.cities || []).slice(0, 3).forEach(function (k) { var c = null; (inst.CITY || []).forEach(function (x) { if (x.k === k) c = x; }); if (!c) return; var d = new Date(p + c.o * 3600000); out.push(c.n + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes())); }); } catch (e) { /* 略過 */ }
      return out.join('　');
    }

    function flipTo(t, ch) {   // 翻頁數字：停著的時候翻一下，撥動中直接換（不然一路翻個不停）
      if (t.textContent === ch) return;
      if (LOOK.theme !== 'yesterday' || mode !== 'idle' || still() || !t.textContent) { t.textContent = ch; return; }
      t.classList.remove('flip'); try { void t.getBBox(); } catch (e) { /* 略過 */ } t.classList.add('flip');
      setTimeout(function () { t.textContent = ch; }, 170);
    }
    function render() {
      if (!D) return;
      var p = P(), d = disp(p), tod = todOf(d), away = Math.abs(off) > .5;
      rot(D.gH, -tod / 4); rot(D.gEv, -tod / 4); rot(D.gM, -(tod % 60) * 6);
      for (var i = 0; i < D.gears.length; i++) D.gears[i].el.setAttribute('transform', 'rotate(' + ((tod * 3 * D.gears[i].k + D.gears[i].o) % 360).toFixed(2) + ')');
      if (C3 && D.svg.classList.contains('c3on')) C3.time(d, tod, mode !== 'idle');
      var hr = Math.floor(tod / 60);
      if (hr !== lastHour) { if (lastHour >= 0 && mode !== 'idle') { try { navigator.vibrate && navigator.vibrate(3); } catch (e) { /* 略過 */ } } lastHour = hr; }
      if (!away) { var s = d.getSeconds(); if (D.dSec.textContent !== pad(s)) D.dSec.textContent = pad(s); }
      var secf = d.getSeconds() + d.getMilliseconds() / 1000;
      if (LOOK.theme === 'clockwork') D.cwS.setAttribute('transform', 'rotate(' + (secf * 6).toFixed(1) + ' 195 253)');
      else if (LOOK.theme === 'neon') D.neBar.setAttribute('width', (secf / 60 * 322).toFixed(1));
      var near = nearest(2.5), key = Math.floor(tod) + '|' + d.getDate() + '|' + (away ? Math.round(off) : 'n') + '|' + (near ? near.ev.id : '') + '|' + lang();
      if (key === lastKey) return;
      lastKey = key;
      D.g.classList.toggle('away', away);
      var sp = sayParts(d.getHours(), d.getMinutes());
      while (D.say.firstChild) D.say.removeChild(D.say.firstChild);
      if (sp[1]) { var t1 = E('tspan', { 'class': 'ap' }, D.say); t1.textContent = sp[0]; var t2 = E('tspan', {}, D.say); t2.textContent = sp[1]; }
      var hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
      D.dMain.textContent = hm;
      D.cwM.setAttribute('transform', 'rotate(' + ((tod % 60) * 6).toFixed(2) + ' 195 232)'); D.cwH.setAttribute('transform', 'rotate(' + ((tod / 60 % 12) * 30).toFixed(2) + ' 195 232)');
      for (i = 0; i < 3; i++) D.ne[i].textContent = hm;
      var four = hm.replace(':', '');
      for (i = 0; i < 4; i++) flipTo(D.yd[i], four.charAt(i));
      var on3 = D.svg.classList.contains('c3on'), needHM = on3 && (LOOK.theme === 'liquid' || LOOK.theme === 'clockwork' || LOOK.theme === 'rose');
      D.date.textContent = (needHM ? pad(d.getHours()) + ':' + pad(d.getMinutes()) + '　' : '') + dateText(d) + (dateTail && !needHM ? ' · ' + dateTail : '');
      D.sub.textContent = away ? offText(off) + '　' + cityLine(p) : '';
      var showTip = !away && !LK.open;
      D.tip.textContent = showTip ? T('clock.hint.l', '拖曳刻度撥動時間') : ''; D.tip2.textContent = showTip ? T('clock.hint.r', '點懷錶打開') : '';
      D.pillT.textContent = T('clock.back', '回到現在');
      rot2(D.hubM, (tod % 60) * 6); rot2(D.hubH, (tod / 60 % 12) * 30);
      D.pw.classList.toggle('hide', away && !LK.open);
      sky(tod / 60);
      for (i = 0; i < evs.length; i++) if (evs[i].el && evs[i].type === 'fav') evs[i].el.style.display = Math.abs(evs[i].at - p) < 43200000 ? '' : 'none';
      if (D.nowMark) rot(D.nowMark, todOf(disp(Date.now())) / 4);
      active = near ? near.ev : null;
      D.g.classList.toggle('carded', !!active);
      if (active) {
        while (D.cIcon.firstChild) D.cIcon.removeChild(D.cIcon.firstChild);
        if (active.type === 'fav') {
          E('path', { d: 'M0-9l2.6 6.4L9 0 2.6 2.6 0 9-2.6 2.6-9 0l6.4-2.6z', fill: '#D1B991' }, D.cIcon);
          D.c1.textContent = T('clock.fav', '收藏') + ' · ' + clip(active.who, 8);
          D.c2.textContent = clip(active.text, 15.5);
          var fd = disp(active.at); D.c3.textContent = (fd.getMonth() + 1) + '/' + fd.getDate() + ' ' + pad(fd.getHours()) + ':' + pad(fd.getMinutes());
        } else {
          E('path', { d: 'M-7 5q0-12.5 7-12.5T7 5z', fill: 'none', stroke: '#ECF1F8', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }, D.cIcon); E('circle', { cx: 0, cy: 8, r: 1.6, fill: '#ECF1F8' }, D.cIcon);
          D.c1.textContent = T('clock.alarm', '鬧鐘') + (active.label ? ' · ' + clip(active.label, 8) : '');
          D.c2.textContent = clip(active.who ? T('clock.alarm.by', '{who} 會在這時候叫你').replace('{who}', active.who) : (active.label || T('clock.alarm', '鬧鐘')), 15.5);
          D.c3.textContent = pad(Math.floor(active.tod / 60)) + ':' + pad(active.tod % 60);
        }
        D.card.querySelector('.ca-go').style.display = active.type === 'fav' ? '' : 'none'; tokens(D.cIcon);
      }
    }

    // ── 物理：慣性滑行、磁吸到事件、欠阻尼彈簧彈回現在 ──
    var raf = 0, tid = 0, LIM = 7 * 1440, snapNext = false;
    var painting = false;
    function kick() { if (!painting || raf || !D) return; clearTimeout(tid); tid = 0; lastT = performance.now(); raf = requestAnimationFrame(step); }
    function settle() {   // 停下來：附近有事件就吸過去
      var n = nearest(8);
      if (n && Math.abs(n.d) > .05) { target = off + n.d; mode = 'glide'; return; }
      mode = 'idle'; idleAt = performance.now();
    }
    function step(now) {
      raf = 0;
      if (!D || !D.g.isConnected) { D = null; return; }
      var dt = Math.min(48, now - lastT); lastT = now;
      if (mode === 'coast') {
        off += vel * dt; vel *= Math.exp(-dt / 430);
        if (off > LIM || off < -LIM) { off = Math.max(-LIM, Math.min(LIM, off)); vel = 0; }
        if (Math.abs(vel) < 0.0006) { vel = 0; settle(); }
      } else if (mode === 'glide') {
        off += (target - off) * (1 - Math.exp(-dt / 85));
        if (Math.abs(target - off) < .04) { off = target; if (snapNext) { snapNext = false; settle(); } else { mode = 'idle'; idleAt = now; } }
      } else if (mode === 'spring') {
        var n = Math.max(1, Math.ceil(dt / 8)), h = dt / n, w = 0.0092, z = 0.46;
        for (var i = 0; i < n; i++) { vel += (-w * w * off - 2 * z * w * vel) * h; off += vel * h; }
        if (Math.abs(off) < .03 && Math.abs(vel) < 0.0004) { off = 0; vel = 0; mode = 'idle'; }
      } else if (mode === 'idle' && off !== 0 && !active && now - idleAt > 10000) { vel = 0; mode = 'spring'; }   // 放著不管十秒，自己彈回現在
      if (LK.mode === 'coast') {
        LK.phi += LK.v * dt; LK.v *= Math.exp(-dt / 340);
        if (Math.abs(LK.v) < 0.02) { LK.target = Math.round(LK.phi / 72) * 72; LK.mode = 'spring'; }
      } else if (LK.mode === 'spring') {
        var n2 = Math.max(1, Math.ceil(dt / 8)), h2 = dt / n2, w2 = 0.0125, z2 = 0.5;
        for (var j = 0; j < n2; j++) { LK.v += (-w2 * w2 * (LK.phi - LK.target) - 2 * z2 * w2 * LK.v) * h2; LK.phi += LK.v * h2; }
        if (Math.abs(LK.phi - LK.target) < .1 && Math.abs(LK.v) < 0.002) { LK.phi = LK.target; LK.v = 0; LK.mode = 'idle'; try { navigator.vibrate && navigator.vibrate(3); } catch (er) { /* 略過 */ } }
      }
      if (LK.mode !== 'idle') placeWheel();
      var tgx = scrub && scrub.wheel ? LK.tx : 0, tgy = scrub && scrub.wheel ? LK.ty : 0, tilting = false;
      if (Math.abs(tgx - LK.cx) > .05 || Math.abs(tgy - LK.cy) > .05) { var kk = 1 - Math.exp(-dt / 110); LK.cx += (tgx - LK.cx) * kk; LK.cy += (tgy - LK.cy) * kk; tilting = true; } else { LK.cx = tgx; LK.cy = tgy; }
      if (D.tilt) D.tilt.style.transform = 'rotateX(' + LK.cy.toFixed(2) + 'deg) rotateY(' + LK.cx.toFixed(2) + 'deg)';
      var hold = scrub && !scrub.wheel && !scrub.lid && !scrub.shop, gx = hold ? C3T.tx : 0, gy = hold ? C3T.ty : 0;
      if (Math.abs(gx - C3T.cx) > .05 || Math.abs(gy - C3T.cy) > .05) { var k3 = 1 - Math.exp(-dt / 120); C3T.cx += (gx - C3T.cx) * k3; C3T.cy += (gy - C3T.cy) * k3; tilting = true; } else { C3T.cx = gx; C3T.cy = gy; }
      if (C3) C3.tilt(C3T.cx, C3T.cy);
      render();
      if (mode === 'idle' && !scrub && LK.mode === 'idle' && !tilting) tid = setTimeout(function () { tid = 0; kick(); }, off === 0 ? 500 : 250); else raf = requestAnimationFrame(step);
    }
    var scrub = null, lastTap = 0;
    function wire(d) {
      function loc(e) { var r = d.svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 390, y = (e.clientY - r.top) / r.height * 352; return { x: x, y: y, a: Math.atan2(x - CX, CY - y) / RAD, r: Math.sqrt((x - CX) * (x - CX) + (CY - y) * (CY - y)), la: Math.atan2(x - LX, LY - y) / RAD, lr: Math.sqrt((x - LX) * (x - LX) + (y - LY) * (y - LY)) }; }
      var stop = function (e) { e.stopPropagation(); };
      ['touchstart', 'touchmove', 'touchend', 'mousedown', 'pointerdown', 'pointermove'].forEach(function (t) { d.svg.addEventListener(t, stop, { passive: true }); });   // 別讓模板把它當成左右換分頁的手勢
      var holdT = 0;
      d.hit.addEventListener('pointerdown', function (e) {
        var l = loc(e);
        try { d.hit.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
        clearTimeout(holdT);
        holdT = setTimeout(function () { if (scrub && scrub.moved < (scrub.wheel || scrub.lid ? 6 : .45)) { scrub.held = true; try { navigator.vibrate && navigator.vibrate(8); } catch (er) { /* 略過 */ } openShop(); } }, 620);   // 長按：進時鐘設計工坊
        if (Math.abs(l.x - 364) < 18 && Math.abs(l.y - 20) < 18) { scrub = { id: e.pointerId, shop: true, moved: 0, hist: [[0, 0]], x: l.x, y: l.y }; return; }
        if (LK.open && l.x < LX - LR - 4 && l.y > LY - LR && l.r < R3 - 14) { scrub = { id: e.pointerId, lid: true, moved: 0, hist: [[0, 0]], x: l.x, y: l.y }; return; }   // 按在掀開的錶蓋上：放開時合上
        if (LK.open && l.lr <= LR + 2) {   // 懷錶開著：在錶面上拖是轉相片
          scrub = { id: e.pointerId, wheel: true, a: l.la, moved: 0, x: l.x, y: l.y, hist: [[performance.now(), LK.phi]] };
          LK.tx = (l.x - LX) / LR * 13; LK.ty = -(l.y - LY) / LR * 13;
          LK.mode = 'drag'; LK.v = 0; kick(); return;
        }
        C3T.tx = Math.max(-16, Math.min(16, -(l.y - 150) / 150 * 14)); C3T.ty = Math.max(-20, Math.min(20, (l.x - 195) / 195 * 18));
        var flat = !d.svg.classList.contains('c3on');
        scrub = { id: e.pointerId, a: l.a, gear: (flat && l.r < R2 && l.r > R3 - 14) ? 1 / 6 : 4, flat: flat, moved: 0, hist: [[performance.now(), off]], tapA: l.a, tapR: l.r, lr: l.lr };
        mode = 'drag'; vel = 0; d.g.classList.add('grab'); kick();
      });
      d.hit.addEventListener('pointermove', function (e) {
        if (!scrub || e.pointerId !== scrub.id) return;
        var l = loc(e), now = performance.now(), dd;
        if (scrub.lid || scrub.shop) { scrub.moved += Math.abs(l.x - scrub.x) + Math.abs(l.y - scrub.y); scrub.x = l.x; scrub.y = l.y; return; }
        if (scrub.wheel) {
          dd = l.la - scrub.a; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
          scrub.a = l.la; scrub.moved += Math.abs(l.x - scrub.x) + Math.abs(l.y - scrub.y); scrub.x = l.x; scrub.y = l.y;
          LK.tx = Math.max(-15, Math.min(15, (l.x - LX) / LR * 13)); LK.ty = Math.max(-15, Math.min(15, -(l.y - LY) / LR * 13));
          if (scrub.moved < 5 || l.lr < 12) return;
          LK.phi += dd; scrub.hist.push([now, LK.phi]); while (scrub.hist.length > 2 && now - scrub.hist[0][0] > 90) scrub.hist.shift();
          return;
        }
        dd = l.a - scrub.a; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
        scrub.a = l.a; scrub.moved += Math.abs(dd);
        C3T.tx = Math.max(-16, Math.min(16, -(l.y - 150) / 150 * 14)); C3T.ty = Math.max(-20, Math.min(20, (l.x - 195) / 195 * 18));
        if (scrub.moved < .45) return;
        var nx = off - dd * scrub.gear;   // 刻度跟著手指走：往右拖＝時間往回
        if (nx > LIM) nx = LIM + (nx - LIM) * .25; if (nx < -LIM) nx = -LIM + (nx + LIM) * .25;
        off = nx;
        scrub.hist.push([now, off]); while (scrub.hist.length > 2 && now - scrub.hist[0][0] > 90) scrub.hist.shift();
      });
      function up(e) {
        if (!scrub || e.pointerId !== scrub.id) return;
        var s = scrub, now = performance.now(), h0 = s.hist[0], h1 = s.hist[s.hist.length - 1], v = h1[0] - h0[0] > 12 ? (h1[1] - h0[1]) / (h1[0] - h0[0]) : 0;
        scrub = null; d.g.classList.remove('grab'); clearTimeout(holdT);
        if (s.held) { if (!s.wheel && !s.lid && !s.shop) { mode = 'idle'; idleAt = now; } else if (s.wheel) LK.mode = 'idle'; kick(); return; }
        if (s.shop) { if (e.type === 'pointerup') openShop(); kick(); return; }
        if (s.lid) { if (s.moved < 8 && e.type === 'pointerup') setLocket(false); kick(); return; }
        if (s.wheel) {
          if (s.moved < 5 && e.type === 'pointerup') { LK.mode = 'idle'; tapLocket(s.x, s.y); kick(); return; }
          if (Math.abs(v) > 0.05 && e.type === 'pointerup') { LK.v = Math.max(-1.5, Math.min(1.5, v)); LK.mode = 'coast'; } else { LK.v = 0; LK.target = Math.round(LK.phi / 72) * 72; LK.mode = 'spring'; }
          kick(); return;
        }
        off = Math.max(-LIM, Math.min(LIM, off));
        if (s.moved < .45 && e.type === 'pointerup') {
          if (now - lastTap < 330) { lastTap = 0; vel = 0; mode = 'spring'; kick(); return; }   // 點兩下：彈回現在
          lastTap = now;
          if (s.flat && s.tapR > R3 - 14 && s.tapR < R0 + 14 && Math.abs(s.tapA) > 1.2) { target = off + s.tapA * 4; snapNext = true; mode = 'glide'; kick(); return; }   // 點刻度：那個時間滑到指針下，附近有事件就吸上去
          mode = 'idle'; idleAt = now;
          if (!LK.open && s.lr < 84 && Math.abs(off) < .5) setLocket(true);   // 點鐘盤中間：打開相片盤
          kick(); return;
        }
        if (Math.abs(v) > 0.004 && e.type === 'pointerup') { vel = Math.max(-2.4, Math.min(2.4, v)); mode = 'coast'; } else settle();
        kick();
      }
      d.hit.addEventListener('pointerup', up);
      d.hit.addEventListener('pointercancel', up);
      d.pill.addEventListener('click', function (e) { e.stopPropagation(); vel = 0; mode = 'spring'; kick(); });
      d.card.addEventListener('click', function (e) { e.stopPropagation(); if (active && active.type === 'fav') { try { W.go('Favorites.html'); } catch (er) { /* 略過 */ } } });
    }

    function tag() {
      var ns = doc.querySelectorAll('.num'), i, h = hero && hero.isConnected ? hero : null;
      for (i = 0; i < ns.length; i++) {
        if (ns[i].__wk) continue;   // 分過類的不用每秒重算
        ns[i].__wk = 1;
        if (ns[i].classList.contains('wos-src')) { h = ns[i]; continue; }
        var fs = parseFloat(getComputedStyle(ns[i]).fontSize);
        ns[i].classList.toggle('wos-bignum', fs >= 28);
        ns[i].classList.toggle('wos-hero', fs >= 50);
        if (fs >= 50 && !h && /^\s*\d\d:\d\d\s*\d\d\s*$/.test(ns[i].textContent || '')) h = ns[i];
      }
      var svgs = doc.querySelectorAll('svg[role="img"]');
      for (i = 0; i < svgs.length && !D; i++) {
        var isDial = /現在時間/.test(svgs[i].getAttribute('aria-label') || '') || Array.prototype.some.call(svgs[i].querySelectorAll('text'), function (t) { return (t.textContent || '').trim() === '12'; });
        if (isDial) buildDial(svgs[i]);
      }
      if (D && h) {   // 模板原本的數字時間和日期改由鐘盤顯示；留著當時間來源
        hero = h; h.classList.add('wos-src'); h.classList.remove('wos-hero', 'wos-bignum');
        var m = /(\d\d):(\d\d)\s*(\d\d)/.exec(h.textContent);
        if (m) { var nd = new Date(), sk = (+m[1] * 3600 + +m[2] * 60 + +m[3]) - (nd.getHours() * 3600 + nd.getMinutes() * 60 + nd.getSeconds()); if (sk > 43200) sk -= 86400; if (sk < -43200) sk += 86400; if (Math.abs(sk) < 3) sk = 0; if (Math.abs(sk - skew) > 2) { skew = sk; lastKey = ''; evSig = ''; } }
        var de = h.nextElementSibling;
        if (de && de !== dateEl && !de.querySelector('svg')) { dateEl = de; de.classList.add('wos-src'); var parts = (de.textContent || '').split('·'); dateTail = parts.length > 1 ? parts[parts.length - 1].trim() : ''; lastKey = ''; }
      }
      if (D) { var tn = Date.now(); if (tn - evAt > 4000) { evAt = tn; syncEvents(); } if (!raf && !tid) kick(); }
    }
    var deb = 0, mo = null, fallback = 0;
    W.onVisibility(function (visible) {
      painting = visible;
      if (visible) {
        tag();
        try {
          if (!mo) mo = new MutationObserver(function () {
            if (deb || !painting) return;
            deb = setTimeout(function () { deb = 0; if (painting) tag(); }, 400);
          });
          mo.observe(doc.body, { childList: true, subtree: true, characterData: true });
        } catch { fallback = setInterval(tag, 1500); }
        kick();
      } else {
        mo?.disconnect();
        clearInterval(fallback); fallback = 0;
        cancelAnimationFrame(raf); raf = 0;
        clearTimeout(tid); tid = 0;
        clearTimeout(deb); deb = 0;
      }
    });
    document.addEventListener('warmth:lang', function () { lastKey = ''; evSig = ''; });

    // 底部分頁切換：一道細光掠過（跟整支手機換 App 同一套語言）
    var TABS = ['世界時鐘', '鬧鐘', '計時器', '碼錶'], curTab = TABS[0];
    doc.addEventListener('click', function (e) {
      var n = e.target, hops = 0, name = null;
      while (n && n.nodeType === 1 && n !== doc.body && hops < 5) { var tx = (n.textContent || '').trim(); if (TABS.indexOf(tx) >= 0) { name = tx; break; } n = n.parentNode; hops++; }
      if (!name || name === curTab) return;
      var r = n.getBoundingClientRect(); if (r.top < window.innerHeight * 0.7) return;   // 只認底部那一列
      var dir = TABS.indexOf(name) > TABS.indexOf(curTab) ? 1 : -1; curTab = name;
      try { if (window.WarmthFX) window.WarmthFX.slash({ label: name, dir: dir, lite: true }); } catch (er) { /* 略過 */ }
    }, true);
  });

  // TA 幫你設的鬧鐘（phone-agent.js 的 S.alarms）：也列在時鐘的鬧鐘清單裡，標明是誰設的（ta:true）。
  // 不寫進你自己的鬧鐘（warmth.clock.alarms.v1）；在這裡關掉／刪掉，是真的關掉／取消（YWPhoneAgent.clock.taSet／taCancel）。
  // 時間到：時鐘開在畫面上由時鐘響（clock.claim），不然外殼響。清單跟著 TA 那邊的變動更新。
  W.adapt('Clock', function (inst) {
    var A = null;
    try { A = window.top.YWPhoneAgent; } catch (e) { A = null; }
    if (!A || !A.clock || typeof A.alarms !== 'function' || !inst || !inst.state || !Array.isArray(inst.state.alarms)) return;
    var last = '';
    function sync() {
      var now = Date.now(), add = [];
      try {
        A.alarms().forEach(function (a) {
          if (!a || !(a.at > now)) return;
          var d = new Date(a.at);
          add.push({ id: 'ta-' + a.id, taId: a.id, ta: true, at: a.at, h: d.getHours(), m: d.getMinutes(), label: String(a.label || '鬧鐘'), name: String(a.name || ''), by: String(a.by || ''), rep: [], who: 'sys', snd: '', snz: true, on: !a.off });
        });
      } catch (e) { return; }
      add.sort(function (x, y) { return x.at - y.at; });
      var sig = JSON.stringify(add);
      if (sig === last && inst.state.alarms.filter(function (x) { return x.ta; }).length === add.length) return;
      last = sig;
      inst.setState({ alarms: add.concat(inst.state.alarms.filter(function (x) { return !x.ta; })) });
    }
    var off, iv;
    W.onVisibility(function (visible) {
      if (visible) {
        sync();
        off = A.on(sync);
        iv = setInterval(sync, 30000);
      } else {
        clearInterval(iv);
        try { off?.(); } catch { /* 已經卸載 */ }
        off = undefined;
      }
    });
  });
  W.adapt('Clock', function (inst) {
    var isl = null;
    try { isl = window.top.WarmthIsland; } catch (e) { isl = null; }
    if (!W.live || !isl || !isl.timer || !inst || !inst.state || !inst.state.tm || typeof inst.tmTick !== 'function') return;
    var T = isl.timer;
    var release = W.bindHost(function () {
      var hooks = {
        pause: function () {
          var x = inst.state.tm;
          if (!x.run || x.paused) return;
          inst.setState({ tm: Object.assign({}, x, { paused: true, left: Math.max(0, x.endAt - Date.now()) }) });
        },
        resume: function () {
          var x = inst.state.tm;
          if (!x.paused) return;
          inst.setState({ tm: Object.assign({}, x, { paused: false, run: true, endAt: Date.now() + x.left }) });
        },
        cancel: function () {
          inst.setState({ tm: Object.assign({}, inst.state.tm, { run: false, paused: false, left: 0 }) });
        },
        silence: function () {
          // The shell already showed the alert. Retire the completed timer
          // even if this hidden iframe has not received its timeout yet.
          var t = inst.state.tm, r = inst.state.ring;
          if (t.run && !t.paused && t.endAt <= Date.now()) hooks.cancel();
          if (r?.kind === 'timer') inst.setState({ ring: null, kx: 0, kdrag: false });
        }
      };
      // Restoring and immediately cancelling can share one React commit.
      // With a timer in the shell, the first idle state is a real change.
      var g = T.get(), last = g ? undefined : null, rang = false;
      inst.clockIsland = function () {
        if (!inst.clockAttached) return;
        var x = inst.state.tm, ringing = inst.state.ring?.kind === 'timer';
        if (ringing && !rang) { rang = true; last = null; T.ended(hooks); }
        else if (!ringing && rang) { rang = false; T.quiet(); }
        if (ringing) return;
        // A running timer already has an absolute deadline in the shell.
        // Send changes to the deadline and controls, never the display ticks.
        const key = x.paused ? 'paused:' + x.left + ':' + x.total :
          x.run ? 'run:' + x.endAt + ':' + x.total : null;
        if (key === last) return;
        last = key;
        T.sync(x, hooks);
      };
      if (g && !(inst.state.tm.run || inst.state.tm.paused)) {
        inst.setState({ tm: Object.assign({}, inst.state.tm, { run: !g.paused, paused: g.paused,
          total: g.total, endAt: g.endAt, left: g.left }) });
      } else inst.clockIsland();
      return function () {
        T.detach(hooks);
        inst.clockIsland = null;
      };
    });
    W.onOwnerChange(release);
  });
});
