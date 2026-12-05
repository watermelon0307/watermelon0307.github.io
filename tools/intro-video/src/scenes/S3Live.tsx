import React from "react";
import { Img } from "remotion";
import { Callout, Glass, Wave } from "../kit/Bits";
import { seq, seqFrame, still } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, pulse, settle } from "../kit/time";
import { T } from "../schedule";
import { C, F } from "../theme";
import VO from "../vo-call.gen.json";

/** Live2D 片段從第幾秒開始播。有「說話版」（照語音逐格開合嘴）就用它，沒有就用原本那段。 */
const TALK = !!seq("live2d-songzhiyuan-talk");
export const L2D = { name: TALK ? "live2d-songzhiyuan-talk" : "live2d-songzhiyuan", start: 0 };
/** 片段第 0 秒對應的影片時間 */
export const L2D_T0 = T.live - 0.45;
/** 宋知远開口的影片時間（gen-voice.py 依長度排好的 at；錄說話版 Live2D 也讀同一個值） */
export const VO_AT = L2D_T0 + ((VO as { at?: number }).at ?? 9.43);
export const VO_DUR: number = VO.duration;

/** 片段裡的表情時間表（秒，片段時間）：開心 → 害羞 → 調侃 →（通話時邊說邊笑、傾身靠近） */
const EMOS: [number, number, string][] = [
  [1.65, 4.3, "表情 · 开心"],
  [4.55, 7.0, "表情 · 害羞"],
  [7.25, 8.6, "表情 · 调侃"],
];

/** 台詞拆成兩句（照語音的逐字時間）：在第一個「。？！…—」斷開，前後都至少 6 個字才斷 */
const LINES = (() => {
  const out: { from: number; to: number; chars: { c: string; at: number }[] }[] = [];
  const P = /[。？！…—，]/;
  const all: string[] = VO.chars;
  let cur: { c: string; at: number }[] = [];
  all.forEach((c: string, i: number) => {
    cur.push({ c, at: VO.starts[i] });
    const endOfRun = P.test(c) && !P.test(all[i + 1] ?? "");
    const canBreak = out.length === 0 && endOfRun && c !== "，" && cur.length >= 6 && all.length - i - 1 >= 6;
    if (canBreak || i === all.length - 1) {
      out.push({ from: cur[0].at, to: VO.ends[i], chars: cur });
      cur = [];
    }
  });
  return out;
})();
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

/** 第 3 幕：Live2D 立繪滿版登場 → 打電話給 TA。 */
export const S3Live: React.FC<{ t: number }> = ({ t }) => {
  const b24 = T.live;
  const b28 = bar(28);
  const out = T.music;
  const info = seq(L2D.name);
  // 片段長 14 秒、頭尾不相接，所以不循環：最後不到一秒停在末格，那時角色已在淡出
  const seq0 = L2D_T0;
  const at = L2D.start + Math.max(0, t - seq0);

  const enter = prog(t, b24 - 0.45, b24 + 1.1, E.out);
  const toCall = prog(t, b28 - 0.45, b28 + 0.75, E.swift);
  const leave = prog(t, out - 0.8, out - 0.1, E.in);
  const beatP = pulse(t, 5);
  // 中段慢慢推近臉部，再在通話段拉回
  const push = prog(t, bar(26) - 0.2, b28 - 0.5, E.inOut) * (1 - toCall);

  // 角色：先置中偏右、很大；通話段退到右邊
  const ch = mix(1500, 1380, toCall); // 顯示高度
  const cw = info ? (ch * info.w) / info.h : ch * 0.66;
  const cx = mix(mix(1380, 1300, enter), 1500, toCall);
  const cyTop = mix(mix(-40, -110, enter), -60, toCall);
  const haloR = mix(380, 470, enter) * (1 + beatP * 0.035);

  const phoneIn = settle(t, b28 - 0.3, 1.2, 0.05);
  const subAt = VO_AT - 0.35;
  const subP = prog(t, subAt, subAt + 0.5, E.out);
  const vt = t - VO_AT; // 語音播到第幾秒
  const speaking = vt >= 0 && vt <= VO_DUR;
  const vLevel = speaking ? (VO.env[Math.min(VO.env.length - 1, Math.round(vt * 60))] ?? 0) : 0;
  const line = LINES.find((l) => vt < l.to + 0.18) ?? LINES[LINES.length - 1];

  return (
    <>
      {/* 背後的光環與玻璃塊 */}
      <div
        style={{
          position: "absolute",
          left: cx - haloR * 1.6,
          top: 470 - haloR * 1.6,
          width: haloR * 3.2,
          height: haloR * 3.2,
          background: `radial-gradient(closest-side, rgba(205,181,138,${0.3 * enter}) 0%, rgba(233,183,198,${0.16 * enter}) 40%, rgba(233,183,198,0) 72%)`,
        }}
      />
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: cx - haloR - i * 70,
            top: 470 - haloR - i * 70,
            width: (haloR + i * 70) * 2,
            height: (haloR + i * 70) * 2,
            borderRadius: "50%",
            boxShadow: `inset 0 0 0 1.4px rgba(205,181,138,${(0.34 - i * 0.09) * enter})`,
            transform: `scale(${mix(0.6, 1, prog(t, b24 - 0.3 + i * 0.1, b24 + 1 + i * 0.1, E.out))}) rotate(${t * (8 - i * 3)}deg)`,
          }}
        />
      ))}
      <Glass x={cx - 520} y={260 + Math.sin(t * 0.8) * 12} w={210} h={210} r={44} rot={-12 + t * 1.2} opacity={enter * 0.75 * (1 - toCall)} tint={C.gold} />
      <Glass x={cx + 470} y={760 + Math.cos(t * 0.7) * 14} w={260} h={170} r={40} rot={9 - t * 0.9} opacity={enter * 0.7} tint={C.rose} />
      <Glass x={cx + 420} y={210 + Math.sin(t * 0.6 + 1) * 10} w={130} h={130} r={32} rot={18 + t * 1.6} opacity={enter * 0.6} />

      {/* Live2D 角色（逐格擷取的真實動態） */}
      {info ? (
        <Img
          src={seqFrame(info, at)}
          style={{
            position: "absolute",
            left: cx - cw / 2,
            top: cyTop,
            width: cw,
            height: ch,
            opacity: clamp01(enter * 1.6) * (1 - leave),
            transform: `scale(${mix(1.1, 1, enter) * (1 + push * 0.16)}) translateY(${mix(60, 0, enter) + leave * 80}px)`,
            transformOrigin: "50% 16%",
            filter: enter < 0.98 ? `blur(${((1 - enter) * 14).toFixed(2)}px)` : undefined,
          }}
        />
      ) : null}

      <Title
        t={t}
        a={b24 + 0.2}
        b={b28 - 0.55}
        x={150}
        y={236}
        kicker="06 — LIVE2D"
        en="breathing, blinking, looking back."
        lines={["TA 会呼吸", "也会看着你"]}
        sub="Live2D 立绘 · 眨眼、呼吸、表情"
        size={116}
        accent={C.gold}
      />

      <Callout t={t} a={bar(25) + 0.05} b={b28 - 0.6} x={cx - 470} y={150} tx={cx - 96} ty={206} text="自然眨眼" color={C.gold} />
      <Callout t={t} a={bar(25) + 0.93} b={b28 - 0.5} x={cx + 440} y={640} tx={cx + 150} ty={600} text="呼吸起伏" color={C.gold} />
      {/* 表情標籤：跟著片段裡實際的表情切換 */}
      {EMOS.map(([from, to, label]) => (
        <Callout
          key={label}
          t={t}
          a={seq0 + from}
          b={Math.min(seq0 + to, out - 0.9)}
          x={toCall > 0.5 ? cx + 232 : cx + 440}
          y={toCall > 0.5 ? 452 : 330}
          tx={cx + 110}
          ty={toCall > 0.5 ? 290 : 300}
          text={label}
          color={C.rose}
        />
      ))}

      {/* 臉部特寫小窗：同一段動態的近拍，看得到眨眼與視線 */}
      {(() => {
        const fi = seq("live2d-songzhiyuan-face");
        if (!fi) return null;
        const p = settle(t, bar(26) - 0.1, 1.0, 0.05);
        const q = prog(t, b28 - 0.7, b28 - 0.3, E.inOut);
        const o = clamp01(p * 2) * (1 - q);
        if (o <= 0.001) return null;
        const PW = 600;
        const PH = 300;
        const k = 0.86; // 特寫圖縮放
        return (
          <div
            style={{
              position: "absolute",
              left: 150,
              top: mix(780, 736, clamp01(p)),
              width: PW,
              height: PH,
              borderRadius: 40,
              overflow: "hidden",
              opacity: o,
              transform: `scale(${mix(0.9, 1, clamp01(p))})`,
              transformOrigin: "0% 100%",
              background: "linear-gradient(140deg, rgba(255,255,255,0.9), rgba(244,248,253,0.75))",
              boxShadow: `inset 0 0 0 1.4px rgba(255,255,255,0.95), 0 24px 60px rgba(70,100,150,0.2)`,
            }}
          >
            <Img
              src={seqFrame(fi, at)}
              style={{
                position: "absolute",
                left: PW / 2 - 548 * k,
                top: PH / 2 - 690 * k,
                width: fi.w * k,
                height: fi.h * k,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
                borderRadius: 40,
                boxShadow: `inset 0 0 0 1.4px rgba(255,255,255,0.9), inset 0 -70px 60px -30px rgba(10,12,22,0.6)`,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 30,
                bottom: 20,
                fontFamily: F.mono,
                fontSize: 24,
                letterSpacing: "0.26em",
                color: C.gold,
              }}
            >
              CLOSE-UP · 60 FPS
            </div>
          </div>
        );
      })()}

      {/* 通話 */}
      <Phone
        x={mix(200, 400, phoneIn)}
        y={mix(1500, 556, phoneIn) + Math.sin(t * 1.1) * 5}
        w={400}
        ry={mix(40, 16, phoneIn)}
        rx={mix(30, 4, phoneIn)}
        rz={mix(-14, -1.5, phoneIn)}
        opacity={clamp01(phoneIn * 3) * (1 - leave)}
        tint={C.gold}
      >
        {(() => {
          // 撥號片段與通話片段是連續錄的，接起來就是一氣呵成的「撥出 → 接通 → TA 開口」
          const ring = seq("call-ring");
          const live = seq("call-l2d");
          // 響鈴那段有 3.7 秒，這裡只給 2.2 秒：中間等待的部分平滑加速，讓「接通、開口」剛好落在語音開始
          const c0 = b28 - 0.3;
          const ca = Math.max(0, t - c0);
          const ringLen = ring ? ring.frames / ring.fps : 0;
          const D = Math.max(1.4, VO_AT - 0.05 - c0);
          const rt = ca + Math.max(0, ringLen - D) * smooth((ca - 0.35) / (D - 0.85));
          if (ring && ca < D) return <Clip name="call-ring" at={Math.min(rt, ringLen - 1 / 60)} />;
          if (live) return <Clip name="call-l2d" at={ca - D} />;
          return <Shot name={still("call") ? "call" : "chat-main"} />;
        })()}
      </Phone>
      <Title
        t={t}
        a={b28 + 0.25}
        b={out - 0.8}
        x={700}
        y={170}
        kicker="07 — CALL"
        en="call whenever you miss them."
        lines={["想念的时候", "就打给 TA"]}
        size={96}
        accent={C.gold}
        width={620}
      />
      <Glass
        x={1500}
        y={mix(930, 900, subP)}
        w={780}
        h={212}
        r={36}
        opacity={subP * (1 - prog(t, out - 0.9, out - 0.6, E.inOut))}
        tint={C.gold}
      >
        <div style={{ position: "absolute", left: 40, top: 34 }}>
          <Wave t={t} w={700} h={58} n={54} color={C.gold} seed={9} level={0.12 + 0.88 * vLevel} />
        </div>
        <div
          style={{
            position: "absolute",
            left: 40,
            top: 118,
            fontFamily: F.sans,
            fontSize: 41,
            whiteSpace: "nowrap",
            letterSpacing: "0.06em",
            color: C.ink,
          }}
        >
          {line.chars.map((ch, i) => {
            const lit = prog(vt, ch.at - 0.05, ch.at + 0.12, E.out);
            return (
              <span key={line.from + "-" + i} style={{ opacity: 0.28 + 0.72 * lit }}>
                {ch.c}
              </span>
            );
          })}
        </div>
      </Glass>
      <Chip t={t} a={b28 + 1.9} b={out - 0.85} x={790} y={560} text="语音通话" color={C.gold} />
      <Chip t={t} a={b28 + 2.05} b={out - 0.85} x={1050} y={560} text="视频通话" color={C.rose} />
      <Chip t={t} a={b28 + 2.2} b={out - 0.85} x={790} y={660} text="实时字幕" color={C.gold} />
      <Chip t={t} a={b28 + 2.35} b={out - 0.85} x={1066} y={660} text="真人声线" color={C.rose} />
      <Callout t={t} a={VO_AT + 0.25} b={out - 0.9} x={cx + 250} y={500} tx={cx - 22} ty={400} text="口型同步" color={C.rose} />
    </>
  );
};
