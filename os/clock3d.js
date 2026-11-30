/* 餘溫 WARMTH OS · 立體主題時鐘（clock3d.js）
 *
 * 六款主題各是一只不同的鐘，用 CSS 3D 做出真的前後層次（傾斜時各層會錯開）：
 *   liquid    液態時序 — 一塊厚玻璃圓盤，玻璃指針浮在水面上方，水波一圈圈散開
 *   clockwork 古董機芯 — 裸露的黃銅輪系分成好幾層，前面浮著琺瑯刻度環和藍鋼指針
 *   yesterday 昨日時間 — 奶油色的立體翻頁鐘，數字卡真的往下翻
 *   neon      霓虹時域 — 透視格線地板上投射出來的全息數字，有厚度、有環繞的光環
 *   ocean     深海時鐘 — 一顆玻璃球，裡面有會呼吸的水母，十二顆氣泡繞著球轉
 *   rose      薔薇夜宴 — 厚金框黑琺瑯座鐘，絲絨布幕在後、薔薇在前
 *
 *   WarmthClock3D.mount(wrapEl)            掛到鐘盤的容器上（只做一次）
 *   WarmthClock3D.theme('rose')            換成那一款
 *   WarmthClock3D.time(date, minutesFloat) 目前要顯示的時間（撥動時也一直呼叫）
 *   WarmthClock3D.tilt(xDeg, yDeg)         手指帶動的傾斜
 *   WarmthClock3D.show(bool)               懷錶打開時先讓開
 * 這支只管畫面，不接手勢；手勢、撥時間的物理都在 adapters.js 的時鐘段落。
 */
(function (root) {
  'use strict';
  var doc = root.document, host = null, obj = null, cur = '', last = { hm: '', sec: -1 }, RAD = Math.PI / 180;

  var CSS =
    '.c3{position:absolute;left:0;top:0;width:390px;height:300px;perspective:900px;perspective-origin:50% 46%;pointer-events:none;z-index:2;transition:opacity .3s ease;' +
      '--ha:0deg;--ma:0deg;--sa:0deg;--g:0deg;--tx:0deg;--ty:0deg;font-family:"Cormorant Garamond","Noto Serif TC","Songti TC",Georgia,serif}' +
    '.c3.off{opacity:0}.c3 *{pointer-events:none;box-sizing:border-box}' +
    '.c3 .sway,.c3 .tilt,.c3 .o{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}' +
    '.c3 .sway{left:195px;top:150px;animation:c3Sway 9s ease-in-out infinite alternate}' +
    '@keyframes c3Sway{from{transform:rotateY(-6deg) rotateX(1.5deg)}to{transform:rotateY(6deg) rotateX(-1.5deg)}}' +
    '.c3 .tilt{transform:rotateX(var(--tx)) rotateY(var(--ty))}' +
    '.c3 .d{position:absolute;border-radius:50%;left:calc(var(--r) * -1);top:calc(var(--r) * -1);width:calc(var(--r) * 2);height:calc(var(--r) * 2)}' +
    '.c3 .hd{position:absolute;left:calc(var(--w) / -2);top:calc(var(--l) * -1 + var(--t,0px));width:var(--w);height:var(--l);transform-origin:50% calc(100% - var(--t,0px));transform:translateZ(var(--z)) rotate(var(--a))}' +
    '.c3 svg{position:absolute;overflow:visible}' +
    /* ── 液態時序 ── */
    '.c3 .lq{transform:rotateX(26deg)}' +
    '.c3 .lq .sh{background:radial-gradient(closest-side,rgba(110,150,255,.4),rgba(110,150,255,0));transform:translateZ(-70px) scale(1.15)}' +
    '.c3 .lq .g{border:1.4px solid rgba(225,238,255,.2);background:radial-gradient(circle,rgba(160,190,255,0) 62%,rgba(160,190,255,.07));transform:translateZ(calc(var(--n) * -3.4px))}' +
    '.c3 .lq .top{background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.36),rgba(196,218,255,.12) 44%,rgba(120,150,235,.14) 100%);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6),inset 0 0 34px rgba(170,200,255,.3);overflow:hidden}' +
    '.c3 .lq .iri{background:conic-gradient(from 0deg,#FFC2E4,#BFE6FF,#D6C4FF,#C2FFE9,#FFE8B8,#FFC2E4);-webkit-mask:radial-gradient(circle,transparent 66.5%,#000 68%);mask:radial-gradient(circle,transparent 66.5%,#000 68%);opacity:.75;animation:c3Spin 14s linear infinite;transform:translateZ(.5px)}' +
    '@keyframes c3Spin{to{transform:translateZ(.5px) rotate(360deg)}}' +
    '.c3 .lq .rp{position:absolute;inset:0;border-radius:50%;border:1.2px solid rgba(255,255,255,.55);opacity:0;animation:c3Rip 4.5s ease-out infinite}' +
    '@keyframes c3Rip{0%{transform:scale(.04);opacity:0}12%{opacity:.8}100%{transform:scale(1);opacity:0}}' +
    '.c3 .lq .tk{position:absolute;left:-2.6px;top:-99px;width:5.2px;height:9px;transform-origin:50% 99px;transform:translateZ(2px) rotate(calc(var(--i) * 30deg));border-radius:50% 50% 50% 50%/32% 32% 68% 68%;background:linear-gradient(180deg,#fff,rgba(190,220,255,.45));box-shadow:0 0 6px rgba(190,220,255,.8)}' +
    '.c3 .lq .tk.k{height:17px;left:-3.4px;width:6.8px}' +
    '.c3 .lq .hd{border-radius:8px;background:linear-gradient(90deg,rgba(255,255,255,.85),rgba(205,228,255,.22) 48%,rgba(255,255,255,.7));box-shadow:0 0 0 .8px rgba(255,255,255,.85),0 0 12px rgba(180,210,255,.65)}' +
    '.c3 .lq .hs{background:rgba(8,16,52,.42);box-shadow:none;filter:blur(3px);border-radius:8px}' +
    '.c3 .lq .ss{background:linear-gradient(180deg,#F6E7C2,#D1B991);box-shadow:0 0 8px rgba(246,231,194,.8)}' +
    '.c3 .lq .cap{background:radial-gradient(circle at 34% 28%,#fff,#CFE0FF 50%,#7E96D8);transform:translateZ(22px);box-shadow:0 0 10px rgba(200,220,255,.9)}' +
    /* ── 古董機芯 ── */
    '.c3 .cw{transform:rotateX(14deg) rotateY(-20deg)}' +
    '.c3 .cw svg{left:-130px;top:-130px;width:260px;height:260px}' +
    '.c3 .cw .gr{transform-box:fill-box;transform-origin:center;transform:rotate(calc(var(--g) * var(--k)))}' +
    '.c3 .cw .bal{transform-box:fill-box;transform-origin:center;animation:c3Bal .85s ease-in-out infinite alternate}@keyframes c3Bal{from{transform:rotate(-46deg)}to{transform:rotate(46deg)}}' +
    '.c3 .cw .hd{background:linear-gradient(90deg,#3B55A8,#1B2B66 55%,#2F4690);clip-path:polygon(50% 0,100% 78%,64% 86%,64% 100%,36% 100%,36% 86%,0 78%);filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}' +
    '.c3 .cw .ss{background:#B5654A;clip-path:none;border-radius:1px}' +
    '.c3 .cw .cap{background:radial-gradient(circle at 34% 28%,#FFF3D2,#C9A26A 55%,#7A5A2A);transform:translateZ(24px)}' +
    '.c3 .cw text{font-family:"Cormorant Garamond","Noto Serif TC",Georgia,serif;font-weight:600;text-anchor:middle;dominant-baseline:central;fill:#2A2118}' +
    /* ── 昨日時間 ── */
    '.c3 .yd{transform:rotateX(-13deg) rotateY(-24deg)}' +
    '.c3 .yd .f{position:absolute;backface-visibility:hidden;-webkit-backface-visibility:hidden}' +
    '.c3 .yd .fr{left:-124px;top:-64px;width:248px;height:128px;border-radius:14px;transform:translateZ(38px);background:repeating-linear-gradient(0deg,rgba(120,100,70,.035) 0 1px,transparent 1px 3px),linear-gradient(180deg,#FBF6EA,#EFE6D4 70%,#E3D8C2);box-shadow:inset 0 0 0 1px rgba(255,255,255,.9),inset 0 -10px 16px -10px rgba(120,96,60,.3)}' +
    '.c3 .yd .tp{left:-124px;top:-38px;width:248px;height:76px;border-radius:12px;transform:rotateX(90deg) translateZ(64px);background:repeating-linear-gradient(90deg,transparent 0 5px,rgba(120,100,70,.16) 5px 6.5px) 62px 20px/124px 36px no-repeat,linear-gradient(180deg,#F3EBDA,#FFFBF2)}' +
    '.c3 .yd .rt{left:-38px;top:-64px;width:76px;height:128px;border-radius:12px;transform:rotateY(90deg) translateZ(124px);background:linear-gradient(90deg,#E6DCC7,#D2C6AE)}' +
    '.c3 .yd .lf{left:-38px;top:-64px;width:76px;height:128px;border-radius:12px;transform:rotateY(-90deg) translateZ(124px);background:linear-gradient(90deg,#CFC3AB,#E0D5BF)}' +
    '.c3 .yd .bk{left:-124px;top:-64px;width:248px;height:128px;border-radius:14px;transform:rotateY(180deg) translateZ(38px);background:#D8CCB4}' +
    '.c3 .yd .kn{position:absolute;left:14px;width:26px;height:26px;border-radius:50%;background:radial-gradient(circle at 36% 30%,#FFFDF6,#C9BEA6 60%,#8C8577);box-shadow:0 2px 3px rgba(60,50,30,.35)}' +
    '.c3 .yd .ft{position:absolute;top:60px;width:26px;height:12px;border-radius:0 0 6px 6px;background:#4A463F;transform:translateZ(20px)}' +
    '.c3 .yd .sd{position:absolute;left:-130px;top:62px;width:260px;height:30px;border-radius:50%;background:radial-gradient(closest-side,rgba(4,8,22,.55),transparent);transform:rotateX(90deg) translateZ(-10px)}' +
    '.c3 .yd .win{position:absolute;left:22px;top:26px;width:204px;height:82px;border-radius:10px;background:linear-gradient(180deg,#1E1D1B,#2C2A27);box-shadow:inset 0 2px 6px rgba(0,0,0,.7),0 1px 0 rgba(255,255,255,.8);display:flex;align-items:center;justify-content:center;gap:5px}' +
    '.c3 .yd .nm{position:absolute;left:24px;top:8px;font:italic 600 11px/1 "Cormorant Garamond",Georgia,serif;letter-spacing:.3em;color:#8C8577}' +
    '.c3 .yd .ap{position:absolute;right:24px;top:8px;font:600 9.5px/1 Helvetica,Arial,sans-serif;letter-spacing:.2em;color:#B5654A}' +
    '.c3 .yd .cl{width:8px;height:66px;position:relative}.c3 .yd .cl::before,.c3 .yd .cl::after{content:"";position:absolute;left:1.5px;width:5px;height:5px;border-radius:50%;background:#F4EEE1}.c3 .yd .cl::before{top:20px}.c3 .yd .cl::after{bottom:20px}' +
    '.c3 .yd .fl{position:relative;width:42px;height:66px;perspective:260px}' +
    '.c3 .yd .fl i{position:absolute;left:0;width:100%;height:50%;overflow:hidden;background:linear-gradient(180deg,#45423D,#34322E)}' +
    '.c3 .yd .fl .t,.c3 .yd .fl .a{top:0;border-radius:6px 6px 0 0;border-bottom:.8px solid #0F0E0D}' +
    '.c3 .yd .fl .b,.c3 .yd .fl .z{bottom:0;border-radius:0 0 6px 6px;background:linear-gradient(180deg,#2A2826,#3A3733)}' +
    '.c3 .yd .fl s{position:absolute;left:0;width:100%;height:66px;font:700 50px/66px "Helvetica Neue",Helvetica,Arial,sans-serif;text-align:center;color:#F4EEE1;text-decoration:none}' +
    '.c3 .yd .fl .t s,.c3 .yd .fl .a s{top:0}.c3 .yd .fl .b s,.c3 .yd .fl .z s{bottom:0}' +
    '.c3 .yd .fl .a{transform-origin:50% 100%;backface-visibility:hidden;-webkit-backface-visibility:hidden;z-index:2}' +
    '.c3 .yd .fl .z{transform-origin:50% 0;transform:rotateX(90deg);backface-visibility:hidden;-webkit-backface-visibility:hidden;z-index:2}' +
    /* ── 霓虹時域 ── */
    '.c3 .ne{transform:rotateX(6deg)}' +
    '.c3 .ne .fl{position:absolute;left:-300px;top:-70px;width:600px;height:340px;transform:translateY(128px) rotateX(80deg);background:repeating-linear-gradient(90deg,rgba(86,214,255,.5) 0 1.2px,transparent 1.2px 40px),repeating-linear-gradient(0deg,rgba(124,107,255,.55) 0 1.2px,transparent 1.2px 40px);-webkit-mask:radial-gradient(closest-side,#000 20%,transparent);mask:radial-gradient(closest-side,#000 20%,transparent);animation:c3Grid 2.4s linear infinite}' +
    '@keyframes c3Grid{to{background-position:0 40px,0 40px}}' +
    '.c3 .ne .pj{position:absolute;left:-70px;top:98px;width:140px;height:26px;border-radius:50%;border:1.6px solid #9EF0FF;box-shadow:0 0 18px #56D6FF,inset 0 0 14px rgba(86,214,255,.7)}' +
    '.c3 .ne .cn{position:absolute;left:-150px;top:-60px;width:300px;height:172px;background:linear-gradient(180deg,rgba(86,214,255,0),rgba(86,214,255,.2));clip-path:polygon(0 0,100% 0,72% 100%,28% 100%);animation:c3Flk 2.8s steps(1) infinite}' +
    '@keyframes c3Flk{0%,88%,100%{opacity:1}89%{opacity:.5}91%{opacity:.9}93%{opacity:.6}}' +
    '.c3 .ne .ho{animation:c3Holo 7s ease-in-out infinite alternate}@keyframes c3Holo{from{transform:translateY(-14px) rotateY(-17deg)}to{transform:translateY(-8px) rotateY(17deg)}}' +
    '.c3 .ne .ly{position:absolute;left:-150px;top:-44px;width:300px;height:76px;font:300 68px/76px ui-monospace,"SF Mono",Menlo,"Roboto Mono",Consolas,monospace;letter-spacing:4px;text-align:center;white-space:nowrap;transform:translateZ(var(--z));color:var(--c);opacity:var(--op);text-shadow:0 0 var(--gl) var(--c)}' +
    '.c3 .ne .frm{position:absolute;left:-160px;top:-56px;width:320px;height:112px;border-radius:10px;border:1px solid rgba(158,240,255,.5);transform:translateZ(-24px);background:repeating-linear-gradient(0deg,rgba(86,214,255,.1) 0 1px,transparent 1px 4px);animation:c3Scan 1.2s linear infinite}' +
    '@keyframes c3Scan{to{background-position:0 4px}}' +
    '.c3 .ne .tag{position:absolute;font:500 8.5px/1 ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.2em;color:#9EF0FF;white-space:nowrap;transform:translateZ(30px);text-shadow:0 0 6px #56D6FF}' +
    '.c3 .ne .bar{position:absolute;left:-140px;top:44px;width:280px;height:3px;border-radius:2px;background:rgba(86,214,255,.2);transform:translateZ(30px)}.c3 .ne .bar u{display:block;height:100%;border-radius:2px;background:#C8F8FF;box-shadow:0 0 8px #56D6FF;width:0}' +
    '.c3 .ne .rg{position:absolute;left:-176px;top:-176px;width:352px;height:352px;border-radius:50%;border:1px solid rgba(180,140,255,.55);box-shadow:0 0 12px rgba(180,140,255,.4);transform:rotateX(78deg) rotateZ(0deg);animation:c3Ring 16s linear infinite}' +
    '.c3 .ne .rg.r2{left:-150px;top:-150px;width:300px;height:300px;border-color:rgba(86,214,255,.6);border-style:dashed;animation-duration:11s;animation-direction:reverse}' +
    '@keyframes c3Ring{to{transform:rotateX(78deg) rotateZ(360deg)}}' +
    /* ── 深海時鐘 ── */
    '.c3 .oc{animation:c3Bob 6s ease-in-out infinite alternate}@keyframes c3Bob{from{transform:translateY(-6px)}to{transform:translateY(7px)}}' +
    '.c3 .oc .ray{position:absolute;left:-190px;top:-190px;width:380px;height:380px;transform:translateZ(-90px);background:linear-gradient(100deg,transparent 30%,rgba(168,240,224,.16) 38%,transparent 46%,transparent 52%,rgba(168,240,224,.12) 60%,transparent 70%);animation:c3Ray 8s ease-in-out infinite alternate}' +
    '@keyframes c3Ray{from{transform:translateZ(-90px) skewX(-6deg);opacity:.5}to{transform:translateZ(-90px) skewX(7deg);opacity:1}}' +
    '.c3 .oc .orb{background:radial-gradient(circle at 34% 24%,rgba(255,255,255,.55) 0,rgba(168,240,224,.18) 20%,rgba(40,130,160,.1) 52%,rgba(8,44,74,.42) 100%);box-shadow:inset 0 0 44px rgba(120,235,225,.38),inset -20px -26px 54px rgba(4,26,56,.6),0 0 60px rgba(60,205,215,.3);animation:c3Brt 5.2s ease-in-out infinite alternate}' +
    '@keyframes c3Brt{from{transform:scale(1)}to{transform:scale(1.035)}}' +
    '.c3 .oc .gl{background:radial-gradient(circle at 30% 22%,rgba(255,255,255,.5),rgba(255,255,255,0) 26%);transform:translateZ(30px)}' +
    '.c3 .oc .jl{transform:translateZ(-18px);animation:c3Jel 5.2s ease-in-out infinite alternate}@keyframes c3Jel{from{transform:translateZ(-18px) translateY(4px) scale(1,1)}to{transform:translateZ(-18px) translateY(-6px) scale(1.07,.92)}}' +
    '.c3 .oc .bell{position:absolute;left:calc(var(--bw) / -2);top:-76px;width:var(--bw);height:calc(var(--bw) * .62);border-radius:50% 50% 46% 46%/88% 88% 12% 12%;background:radial-gradient(ellipse at 50% 18%,rgba(242,255,253,.5),rgba(168,240,224,.16) 55%,rgba(116,201,203,.05));box-shadow:inset 0 0 0 1px rgba(201,251,242,.6),inset 0 -8px 14px rgba(168,240,224,.3)}' +
    '.c3 .oc .tn{position:absolute;top:calc(-76px + 62px);width:1.4px;height:var(--tl);background:linear-gradient(180deg,rgba(201,251,242,.8),rgba(201,251,242,0));border-radius:2px;transform-origin:50% 0;animation:c3Ten 3.8s ease-in-out infinite alternate}' +
    '@keyframes c3Ten{from{transform:rotate(-9deg) skewX(-10deg)}to{transform:rotate(9deg) skewX(10deg)}}' +
    '.c3 .oc .dg{position:absolute;left:-90px;top:26px;width:180px;font:500 44px/1 "Cormorant Garamond",Georgia,serif;text-align:center;color:#F2FFFD;letter-spacing:.03em;transform:translateZ(26px);text-shadow:0 0 16px rgba(120,235,225,.9),0 0 3px rgba(255,255,255,.6)}' +
    '.c3 .oc .or{transform:rotateX(74deg) rotateZ(calc(var(--ha) * -1))}' +
    '.c3 .oc .bb{position:absolute;left:-5px;top:-5px;width:10px;height:10px;transform:rotate(calc(var(--i) * 30deg)) translateY(-132px) rotate(calc(var(--i) * -30deg + var(--ha))) rotateX(-74deg)}' +
    '.c3 .oc .bb::before{content:"";position:absolute;inset:0;border-radius:50%;border:1px solid rgba(201,251,242,.8);background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.8),rgba(168,240,224,.1) 60%)}' +
    '.c3 .oc .bb.k::before{inset:-3px}' +
    '.c3 .oc .mn{transform:rotateX(74deg) rotateZ(var(--ma))}.c3 .oc .mn b{position:absolute;left:-4px;top:-118px;width:8px;height:8px;border-radius:50%;background:#F2FFFD;box-shadow:0 0 12px 3px rgba(120,235,225,.95)}' +
    '.c3 .oc .now{position:absolute;left:-9px;top:104px;width:18px;height:18px;border-radius:50%;border:1.5px solid #F2FFFD;box-shadow:0 0 14px rgba(120,235,225,.95);transform:translateZ(60px)}' +
    /* ── 薔薇夜宴 ── */
    '.c3 .ro{transform:rotateX(8deg) rotateY(16deg)}' +
    '.c3 .ro .vv{position:absolute;left:-200px;top:-170px;width:400px;height:340px;transform:translateZ(-84px);background:repeating-linear-gradient(94deg,#2A0810 0 16px,#5C1526 30px,#3A0D18 42px,#220610 58px);-webkit-mask:radial-gradient(closest-side,#000 40%,transparent 96%);mask:radial-gradient(closest-side,#000 40%,transparent 96%);opacity:.9}' +
    '.c3 .ro .bz{background:conic-gradient(from 200deg,#F6E3B4,#8E6E3C,#F9EDCB,#A9824C,#EFD9A6,#7A5A2A,#F6E3B4);transform:translateZ(calc(var(--n) * -3px));box-shadow:0 0 0 .6px rgba(60,40,10,.6)}' +
    '.c3 .ro .dl{background:radial-gradient(circle at 36% 26%,#3F252C 0,#12080C 46%,#060305 100%);box-shadow:inset 0 0 0 1.5px #CBA56E,inset 0 0 0 5px rgba(203,165,110,.14),inset 0 0 30px rgba(0,0,0,.8);transform:translateZ(2px);overflow:hidden}' +
    '.c3 .ro .dl::after{content:"";position:absolute;left:-10%;top:-30%;width:70%;height:80%;border-radius:50%;background:linear-gradient(140deg,rgba(255,255,255,.2),rgba(255,255,255,0) 55%);transform:rotate(-18deg)}' +
    '.c3 .ro .nu{position:absolute;left:-14px;top:-9px;width:28px;height:18px;font:600 13px/18px "Cormorant Garamond","Noto Serif TC",Georgia,serif;text-align:center;color:#E7C98C;text-shadow:0 1px 0 #000;transform:translateZ(3px) translate(calc(var(--x) * 1px),calc(var(--y) * 1px))}' +
    '.c3 .ro .nu.k{font-size:16px;color:#F9EDCB}' +
    '.c3 .ro .hd{background:linear-gradient(90deg,#F9EDCB,#B88A45 55%,#EFD9A6);filter:drop-shadow(0 2px 2px rgba(0,0,0,.7))}' +
    '.c3 .ro .hh{clip-path:polygon(50% 0,78% 20%,60% 30%,66% 100%,34% 100%,40% 30%,22% 20%)}' +
    '.c3 .ro .mm{clip-path:polygon(50% 0,74% 14%,60% 21%,62% 100%,38% 100%,40% 21%,26% 14%)}' +
    '.c3 .ro .ss{background:#C8556C;border-radius:1px}' +
    '.c3 .ro .cap{background:radial-gradient(circle at 34% 28%,#FFB6C4,#B4384F 50%,#4A0E1B);transform:translateZ(24px);box-shadow:0 0 0 1.5px #CBA56E}' +
    '.c3 .ro .rs{left:calc(var(--x) * 1px);top:calc(var(--y) * 1px);transform:translateZ(calc(var(--z) * 1px));filter:drop-shadow(0 4px 5px rgba(0,0,0,.6))}' +
    '.c3 .ro .pt{position:absolute;left:calc(var(--x) * 1px);top:-150px;width:9px;height:12px;border-radius:60% 40% 60% 40%/70% 50% 50% 30%;background:linear-gradient(140deg,#C8556C,#7A1E2E);transform:translateZ(calc(var(--z) * 1px));opacity:0;animation:c3Pet var(--d) linear infinite;animation-delay:var(--dl)}' +
    '@keyframes c3Pet{0%{opacity:0;transform:translateZ(calc(var(--z) * 1px)) translate(0,0) rotate3d(1,1,0,0deg)}10%{opacity:.9}90%{opacity:.8}100%{opacity:0;transform:translateZ(calc(var(--z) * 1px)) translate(-40px,300px) rotate3d(1,1,0,540deg)}}' +
    '@media (prefers-reduced-motion:reduce){.c3 *{animation:none!important}}';

  function gearPath(r, teeth) {
    var d = '', n = teeth * 4, ri = r * 0.86;
    for (var i = 0; i < n; i++) {
      var k = i % 4, rad = (k === 1 || k === 2) ? r : ri;
      var ang = (i + (k === 1 ? 0.22 : k === 3 ? 0.22 : -0.22 + (k === 0 ? 0.44 : 0))) / n * Math.PI * 2;
      d += (i ? 'L' : 'M') + (rad * Math.cos(ang)).toFixed(2) + ' ' + (rad * Math.sin(ang)).toFixed(2);
    }
    return d + 'Z';
  }
  function gear(x, y, r, teeth, k, col, sw) {
    var sp = '';
    for (var i = 0; i < 5; i++) { var a = i * 72 * RAD; sp += 'M' + (r * .2 * Math.cos(a)).toFixed(1) + ' ' + (r * .2 * Math.sin(a)).toFixed(1) + 'L' + (r * .68 * Math.cos(a)).toFixed(1) + ' ' + (r * .68 * Math.sin(a)).toFixed(1); }
    return '<g transform="translate(' + (130 + x) + ' ' + (130 + y) + ')"><g class="gr" style="--k:' + k + '">' +
      '<path d="' + gearPath(r, teeth) + '" fill="' + col + '" fill-opacity=".2" stroke="' + col + '" stroke-width="' + (sw || 1.6) + '" stroke-linejoin="round"/>' +
      '<circle r="' + (r * .7).toFixed(1) + '" fill="none" stroke="' + col + '" stroke-width="1.2"/><circle r="' + (r * .2).toFixed(1) + '" fill="' + col + '" fill-opacity=".55" stroke="' + col + '"/>' +
      '<path d="' + sp + '" stroke="' + col + '" stroke-width="2" stroke-linecap="round"/></g></g>';
  }
  function layer(z, inner) { return '<svg viewBox="0 0 260 260" style="transform:translateZ(' + z + 'px)">' + inner + '</svg>'; }
  function rose(r) {
    var s = '', i, a;
    s += '<path d="M' + (-r * .4) + ' ' + (r * .7) + 'q' + (-r * 1.2) + ' ' + (r * .1) + ' ' + (-r * 1.5) + ' ' + (r * .9) + 'q' + (r * 1.2) + ' ' + (r * .2) + ' ' + (r * 1.5) + ' ' + (-r * .9) + 'Z" fill="#1B2A21" stroke="#CBA56E" stroke-width=".6"/>';
    s += '<path d="M' + (r * .4) + ' ' + (r * .7) + 'q' + (r * 1.1) + ' ' + (r * .3) + ' ' + (r * 1.3) + ' ' + (r * 1.1) + 'q' + (-r * 1.1) + ' 0 ' + (-r * 1.3) + ' ' + (-r * 1.1) + 'Z" fill="#1B2A21" stroke="#CBA56E" stroke-width=".6"/>';
    for (i = 0; i < 5; i++) { a = (i * 72 - 90) * RAD; s += '<circle cx="' + (r * .52 * Math.cos(a)).toFixed(1) + '" cy="' + (r * .52 * Math.sin(a)).toFixed(1) + '" r="' + (r * .62).toFixed(1) + '" fill="#5A1222" stroke="#2E0810" stroke-width=".7"/>'; }
    for (i = 0; i < 5; i++) { a = (i * 72 - 54) * RAD; s += '<circle cx="' + (r * .3 * Math.cos(a)).toFixed(1) + '" cy="' + (r * .3 * Math.sin(a)).toFixed(1) + '" r="' + (r * .46).toFixed(1) + '" fill="#8A2037" stroke="#3A0B16" stroke-width=".6"/>'; }
    s += '<circle r="' + (r * .34).toFixed(1) + '" fill="#B4384F" stroke="#4A0E1B" stroke-width=".6"/>';
    s += '<path d="M0 0c' + (r * .12) + ' 0 ' + (r * .16) + ' ' + (r * .12) + ' ' + (r * .08) + ' ' + (r * .2) + 'c' + (-r * .12) + ' ' + (r * .12) + ' ' + (-r * .32) + ' 0 ' + (-r * .28) + ' ' + (-r * .2) + '" fill="none" stroke="#E7A6AE" stroke-width=".7" stroke-linecap="round"/>';
    return s;
  }
  function hands(cls, spec) {   // spec: [[class, w, l, z, tail, angleVar]…]
    return spec.map(function (h) { return '<i class="hd ' + h[0] + '" style="--w:' + h[1] + 'px;--l:' + h[2] + 'px;--z:' + h[3] + 'px;--t:' + (h[4] || 0) + 'px;--a:var(--' + h[5] + ')"></i>'; }).join('');
  }

  var BUILD = {
    liquid: function () {
      var h = '<div class="o lq"><i class="d sh" style="--r:112px"></i>', i;
      for (i = 6; i >= 1; i--) h += '<i class="d g" style="--r:108px;--n:' + i + '"></i>';
      h += '<div class="d top" style="--r:108px"><i class="rp"></i><i class="rp" style="animation-delay:1.5s"></i><i class="rp" style="animation-delay:3s"></i></div><i class="d iri" style="--r:108px"></i>';
      for (i = 0; i < 12; i++) h += '<i class="tk' + (i % 3 ? '' : ' k') + '" style="--i:' + i + '"></i>';
      h += hands('', [['hs', 9, 58, 1, 8, 'ha'], ['hs', 6, 86, 1, 10, 'ma']]) + hands('', [['hh', 9, 58, 10, 8, 'ha'], ['mm', 6, 86, 15, 10, 'ma'], ['ss', 1.6, 96, 19, 16, 'sa']]);
      return h + '<i class="d cap" style="--r:7px"></i></div>';
    },
    clockwork: function () {
      var B = '#C9A26A', L = '#E9C27A', D = '#A9824C', i, a, ring = '', nums = '', RM = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      var h = '<div class="o cw">';
      h += layer(-40, '<circle cx="130" cy="130" r="112" fill="#1A1410" fill-opacity=".55" stroke="' + D + '" stroke-width="3"/><path d="M130 20V240M20 130H240" stroke="' + D + '" stroke-width="5" stroke-opacity=".5"/><circle cx="130" cy="130" r="96" fill="none" stroke="' + D + '" stroke-width=".8" stroke-dasharray="2 6"/>');
      h += layer(-28, gear(-22, 14, 74, 34, 1, B, 2));
      h += layer(-17, gear(62, -40, 44, 22, -1.545, L) + gear(-70, -58, 30, 15, -2.267, D));
      h += layer(-6, gear(46, 60, 34, 17, 2, L) + gear(-62, 66, 24, 12, 2.83, B) +
        '<g transform="translate(206 62)"><g class="bal"><circle r="20" fill="none" stroke="' + L + '" stroke-width="2.6"/><path d="M-20 0H20M0-20V20" stroke="' + L + '" stroke-width="1.4"/><path d="M0 0c4 0 5 4 2 7c-4 4-11 0-9-7c2-8 12-10 17-4" fill="none" stroke="#FFF3D2" stroke-width=".8"/><circle r="3" fill="#B5654A"/></g></g>');
      h += layer(2, '<path d="M30 118q100-34 200 0v20q-100-30-200 0z" fill="' + B + '" fill-opacity=".85" stroke="#7A5A2A" stroke-width=".8"/><circle cx="48" cy="126" r="4" fill="#3B55A8"/><circle cx="212" cy="126" r="4" fill="#3B55A8"/><circle cx="130" cy="113" r="5" fill="#B5654A" stroke="#FFF3D2" stroke-width=".8"/>');
      for (i = 0; i < 60; i++) { a = i * 6 * RAD; var r0 = i % 5 ? 99 : 95; ring += 'M' + (130 + r0 * Math.sin(a)).toFixed(1) + ' ' + (130 - r0 * Math.cos(a)).toFixed(1) + 'L' + (130 + 103 * Math.sin(a)).toFixed(1) + ' ' + (130 - 103 * Math.cos(a)).toFixed(1); }
      for (i = 0; i < 12; i++) { a = i * 30 * RAD; nums += '<text x="' + (130 + 85 * Math.sin(a)).toFixed(1) + '" y="' + (130 - 85 * Math.cos(a)).toFixed(1) + '" font-size="' + (i % 3 ? 11 : 14) + '">' + RM[i] + '</text>'; }
      h += layer(12, '<defs><radialGradient id="c3En" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#FFFEF9"/><stop offset=".6" stop-color="#F4EDDD"/><stop offset="1" stop-color="#D9CDB4"/></radialGradient></defs>' +
        '<path fill-rule="evenodd" d="M130 20a110 110 0 1 0 .01 0zM130 58a72 72 0 1 1-.01 0z" fill="url(#c3En)" stroke="#7A5A2A" stroke-width="1"/>' +
        '<circle cx="130" cy="130" r="110" fill="none" stroke="' + L + '" stroke-width="3.5"/><circle cx="130" cy="130" r="72" fill="none" stroke="' + L + '" stroke-width="2.5"/>' +
        '<path d="' + ring + '" stroke="#2A2118" stroke-width="1"/>' + nums);
      h += hands('', [['hh', 11, 60, 18, 10, 'ha'], ['mm', 8, 90, 22, 12, 'ma'], ['ss', 1.4, 98, 25, 18, 'sa']]);
      return h + '<i class="d cap" style="--r:6px"></i></div>';
    },
    yesterday: function () {
      var fl = function (k) { return '<b class="fl" data-k="' + k + '"><i class="t"><s></s></i><i class="b"><s></s></i><i class="a"><s></s></i><i class="z"><s></s></i></b>'; };
      return '<div class="o yd"><i class="sd"></i><i class="f bk"></i><i class="f lf"></i>' +
        '<div class="f rt"><i class="kn" style="top:26px"></i><i class="kn" style="top:74px"></i></div><i class="f tp"></i>' +
        '<div class="f fr"><span class="nm">Yesterday</span><span class="ap" data-ap></span><div class="win">' + fl(0) + fl(1) + '<span class="cl"></span>' + fl(2) + fl(3) + '</div></div>' +
        '<i class="ft" style="left:-104px"></i><i class="ft" style="left:78px"></i></div>';
    },
    neon: function () {
      var L = [[-24, '#B48CFF', .22, 0], [-16, '#7C6BFF', .3, 0], [-8, '#5B7CFF', .42, 2], [0, '#56D6FF', .62, 6], [8, '#8DEBFF', .8, 10], [16, '#F2FDFF', 1, 14]], h = '<div class="o ne"><i class="fl"></i><i class="pj"></i><i class="cn"></i><div class="o ho"><i class="frm"></i>';
      L.forEach(function (q) { h += '<div class="ly" data-hm style="--z:' + q[0] + 'px;--c:' + q[1] + ';--op:' + q[2] + ';--gl:' + q[3] + 'px"></div>'; });
      return h + '<span class="tag" style="left:-150px;top:-52px">SYS.TIME</span><span class="tag" style="right:-150px;top:-52px" data-sec></span><div class="bar"><u data-bar></u></div>' +
        '<i class="rg"></i><i class="rg r2"></i></div></div>';
    },
    ocean: function () {
      var h = '<div class="o oc"><i class="ray"></i><div class="o or">', i;
      for (i = 0; i < 12; i++) h += '<i class="bb' + (i % 3 ? '' : ' k') + '" style="--i:' + i + '"></i>';
      h += '</div><div class="o mn"><b></b></div><div class="o jl">';
      [[150, 0], [112, 1], [74, 2]].forEach(function (b) { h += '<i class="bell" style="--bw:' + b[0] + 'px"></i>'; });
      for (i = 0; i < 9; i++) h += '<i class="tn" style="left:' + (-58 + i * 14.5) + 'px;--tl:' + (64 + (i * 37) % 46) + 'px;animation-delay:-' + (i * 0.45) + 's"></i>';
      return h + '</div><i class="d orb" style="--r:106px"></i><div class="dg" data-hm></div><i class="d gl" style="--r:106px"></i></div>';
    },
    rose: function () {
      var h = '<div class="o ro"><i class="vv"></i>', i, a, RM = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      for (i = 5; i >= 0; i--) h += '<i class="d bz" style="--r:' + (106 - i * .4) + 'px;--n:' + i + '"></i>';
      h += '<i class="d dl" style="--r:94px"></i>';
      for (i = 0; i < 12; i++) { a = i * 30 * RAD; h += '<span class="nu' + (i % 3 ? '' : ' k') + '" style="--x:' + (76 * Math.sin(a)).toFixed(1) + ';--y:' + (-76 * Math.cos(a)).toFixed(1) + '">' + RM[i] + '</span>'; }
      h += hands('', [['hh', 14, 54, 10, 8, 'ha'], ['mm', 11, 80, 15, 10, 'ma'], ['ss', 1.4, 86, 19, 16, 'sa']]) + '<i class="d cap" style="--r:6.5px"></i>';
      [[-96, 78, 44, 26], [88, -84, 26, 19], [-58, 104, 60, 12], [104, 60, -22, 15], [-112, -70, -40, 14]].forEach(function (q) { h += '<svg class="rs" viewBox="-40 -40 80 80" width="80" height="80" style="--x:' + (q[0] - 40) + ';--y:' + (q[1] - 40) + ';--z:' + q[2] + '">' + rose(q[3]) + '</svg>'; });
      [[-80, 50, 9, 0], [20, 70, 12, -3], [90, 30, 10, -6], [-20, 80, 14, -8]].forEach(function (q) { h += '<i class="pt" style="--x:' + q[0] + ';--z:' + q[1] + ';--d:' + q[2] + 's;--dl:' + q[3] + 's"></i>'; });
      return h + '</div>';
    }
  };

  function mount(wrap) {
    if (!wrap || !doc) return null;
    if (!doc.getElementById('c3-css')) { var st = doc.createElement('style'); st.id = 'c3-css'; st.textContent = CSS; doc.head.appendChild(st); }
    if (host && host.isConnected) return host;
    host = doc.createElement('div'); host.className = 'c3';
    host.innerHTML = '<div class="sway"><div class="tilt"></div></div>';
    wrap.appendChild(host);
    obj = host.querySelector('.tilt');
    cur = ''; last = { hm: '', sec: -1 };
    return host;
  }
  function theme(id) {
    if (!obj || !BUILD[id] || id === cur) return;
    cur = id; obj.innerHTML = BUILD[id](); last = { hm: '', sec: -1 };
  }
  function flip(el, ch, animate) {   // 翻頁：上半片往下蓋，露出新的數字
    var s = el.querySelectorAll('s'), old = s[1].textContent;
    if (old === ch) return;
    var A = el.querySelector('.a'), Z = el.querySelector('.z');
    s[0].textContent = ch; s[3].textContent = ch;
    if (!animate || !A.animate || !old) { s[1].textContent = ch; s[2].textContent = ch; return; }
    s[2].textContent = old;
    A.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
    Z.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }], { duration: 190, delay: 170, easing: 'ease-out', fill: 'forwards' });
    setTimeout(function () {
      s[1].textContent = ch; s[2].textContent = ch;
      try { A.getAnimations().forEach(function (x) { x.cancel(); }); Z.getAnimations().forEach(function (x) { x.cancel(); }); } catch (e) { /* 略過 */ }
    }, 380);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /** d：要顯示的時間；mins：當天第幾分鐘（帶小數，指針才會平順）；quiet：正在撥動，數字不要一路翻 */
  function time(d, mins, quiet) {
    if (!host || !cur) return;
    var st = host.style, secf = d.getSeconds() + d.getMilliseconds() / 1000;
    st.setProperty('--ma', ((mins % 60) * 6).toFixed(2) + 'deg');
    st.setProperty('--ha', ((mins / 60 % 12) * 30).toFixed(2) + 'deg');
    st.setProperty('--sa', (secf * 6).toFixed(1) + 'deg');
    st.setProperty('--g', (mins * 6).toFixed(1) + 'deg');
    var hm = pad(d.getHours()) + ':' + pad(d.getMinutes()), sec = d.getSeconds(), i;
    if (cur === 'neon' && sec !== last.sec) {
      var b = host.querySelector('[data-bar]'), se = host.querySelector('[data-sec]');
      if (b) b.style.width = (sec / 59 * 100).toFixed(1) + '%'; if (se) se.textContent = 'SEC ' + pad(sec);
    }
    last.sec = sec;
    if (hm === last.hm) return;
    last.hm = hm;
    var els = host.querySelectorAll('[data-hm]'); for (i = 0; i < els.length; i++) els[i].textContent = hm;
    if (cur === 'yesterday') {
      var four = hm.replace(':', ''), fs = host.querySelectorAll('.fl');
      for (i = 0; i < fs.length; i++) flip(fs[i], four.charAt(i), !quiet);
      var ap = host.querySelector('[data-ap]'); if (ap) ap.textContent = d.getHours() < 12 ? 'AM' : 'PM';
    }
  }
  function tilt(x, y) { if (host) { host.style.setProperty('--tx', (+x || 0).toFixed(2) + 'deg'); host.style.setProperty('--ty', (+y || 0).toFixed(2) + 'deg'); } }
  function show(on) { if (host) host.classList.toggle('off', !on); }

  var API = { mount: mount, theme: theme, time: time, tilt: tilt, show: show, themes: Object.keys(BUILD) };
  if (root) root.WarmthClock3D = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
