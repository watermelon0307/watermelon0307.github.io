import React from "react";
import { Img } from "remotion";
import { Glass, Wave } from "../kit/Bits";
import { seq, seqFrame } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, pulse, settle } from "../kit/time";
import { T } from "../schedule";
import { C, F } from "../theme";

/** Live2D 片段從第幾秒開始播 */
export const L2D = { name: "live2d-songzhiyuan", start: 0 };

/** 第 3 幕：Live2D 立繪滿版登場 → 打電話給 TA。 */
export const S3Live: React.FC<{ t: number }> = ({ t }) => {
  const b24 = T.live;
  const b28 = bar(28);
  const out = T.music;
  const info = seq(L2D.name);
  const at = L2D.start + (t - (b24 - 0.8));

  const enter = prog(t, b24 - 0.45, b24 + 1.1, E.out);
  const toCall = prog(t, b28 - 0.45, b28 + 0.75, E.swift);
  const leave = prog(t, out - 0.8, out - 0.1, E.in);
  const beatP = pulse(t, 5);

  // 角色：先置中偏右、很大；通話段退到右邊
  const ch = mix(1500, 1320, toCall); // 顯示高度
  const cw = info ? (ch * info.w) / info.h : ch * 0.66;
  const cx = mix(mix(1380, 1300, enter), 1420, toCall);
  const cyTop = mix(mix(-40, -110, enter), -70, toCall);
  const haloR = mix(380, 470, enter) * (1 + beatP * 0.035);

  const phoneIn = settle(t, b28 - 0.3, 1.2, 0.05);
  const subAt = b28 + 1.5;
  const subP = prog(t, subAt, subAt + 0.6, E.out);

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
          src={seqFrame(info, at, true)}
          style={{
            position: "absolute",
            left: cx - cw / 2,
            top: cyTop,
            width: cw,
            height: ch,
            opacity: clamp01(enter * 1.6) * (1 - leave),
            transform: `scale(${mix(1.1, 1, enter)}) translateY(${mix(60, 0, enter) + leave * 80}px)`,
            transformOrigin: "50% 40%",
            filter: enter < 0.98 ? `blur(${((1 - enter) * 14).toFixed(2)}px)` : undefined,
          }}
        />
      ) : null}

      <Title
        t={t}
        a={b24 + 0.2}
        b={b28 - 0.55}
        x={150}
        y={300}
        kicker="06 — LIVE2D"
        lines={["TA 会呼吸", "也会看着你"]}
        sub="Live2D 立绘 · 眨眼、呼吸、表情"
        size={116}
        accent={C.gold}
      />

      {/* 通話 */}
      <Phone
        x={mix(300, 520, phoneIn)}
        y={mix(1500, 556, phoneIn) + Math.sin(t * 1.1) * 5}
        w={400}
        ry={mix(40, 16, phoneIn)}
        rx={mix(30, 4, phoneIn)}
        rz={mix(-14, -1.5, phoneIn)}
        opacity={clamp01(phoneIn * 3) * (1 - leave)}
        tint={C.gold}
      >
        {seq("call-l2d") ? <Clip name="call-l2d" at={t - (b28 - 0.3)} loop /> : <Shot name="call" />}
      </Phone>
      <Title
        t={t}
        a={b28 + 0.25}
        b={out - 0.8}
        x={790}
        y={150}
        kicker="07 — CALL"
        lines={["想念的时候", "就打给 TA"]}
        size={92}
        accent={C.gold}
        width={700}
      />
      <Glass
        x={1130}
        y={mix(700, 668, subP)}
        w={640}
        h={220}
        r={36}
        opacity={subP * (1 - prog(t, out - 0.9, out - 0.6, E.inOut))}
        tint={C.gold}
      >
        <div style={{ position: "absolute", left: 40, top: 34 }}>
          <Wave t={t} w={560} h={62} n={44} color={C.gold} seed={9} />
        </div>
        <div
          style={{
            position: "absolute",
            left: 40,
            top: 122,
            fontFamily: F.sans,
            fontSize: 42,
            letterSpacing: "0.08em",
            color: C.ink,
          }}
        >
          「今晚的月亮，也替我看看你。」
        </div>
      </Glass>
      <Chip t={t} a={b28 + 1.9} b={out - 0.85} x={900} y={880} text="语音通话" color={C.gold} />
      <Chip t={t} a={b28 + 2.05} b={out - 0.85} x={1160} y={880} text="视频通话" color={C.rose} />
      <Chip t={t} a={b28 + 2.2} b={out - 0.85} x={1420} y={880} text="实时字幕" color={C.gold} />
    </>
  );
};
