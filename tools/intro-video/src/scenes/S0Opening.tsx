import React from "react";
import { Img } from "remotion";
import { Tap } from "../kit/Bits";
import { seq, seqFrame } from "../kit/cap";
import { Moon } from "../kit/Moon";
import { Chip } from "../kit/Type";
import { E, clamp01, prog } from "../kit/time";
import { T } from "../schedule";
import { H, W } from "../theme";

/** 入口頁停多久才「點下去」 */
const GATE = 1.0;
/** 真實開場約 19.4 秒，這一幕只有 14.5 秒：中段平滑加速，省下這麼多秒（字標落在第 6 小節） */
const SKIP = 4.5;

const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

/** 影片時間 → 開場片段時間（頭尾原速，中段加速） */
export const openClipTime = (t: number) => t - GATE + SKIP * smooth((t - 3.6) / 5.4);

/** 第 0 幕：真實的開場動畫，滿版播放。入口頁 → 點一下 → 月亮、水面、蝴蝶、絲帶 → 標誌。 */
export const S0Opening: React.FC<{ t: number }> = ({ t }) => {
  const wide = seq("opening-wide");
  const gate = seq("opening-gate");
  const push = prog(t, 0, T.hero, E.lin);
  const fadeIn = prog(t, 0, 0.9, E.out);
  // 鏡頭往下滑、世界轉亮的同時，開場畫面溶進光裡（不留硬邊）
  const dawn = prog(t, T.hero - 1.5, T.hero - 0.15, E.inOut);
  const inGate = t < GATE && gate;
  const src = inGate
    ? seqFrame(gate, gate.frames / gate.fps - GATE + t)
    : wide
      ? seqFrame(wide, Math.max(0, openClipTime(t)))
      : null;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: -120,
          top: -70,
          width: W + 240,
          height: H + 140,
          overflow: "hidden",
          WebkitMaskImage:
            "radial-gradient(ellipse 60% 58% at 50% 50%, #000 66%, rgba(0,0,0,0.55) 82%, transparent 100%)",
          maskImage:
            "radial-gradient(ellipse 60% 58% at 50% 50%, #000 66%, rgba(0,0,0,0.55) 82%, transparent 100%)",
          opacity: fadeIn * Math.pow(1 - dawn, 1.6),
          filter: dawn > 0.01 ? `brightness(${1 + dawn * 2.2}) saturate(${1 - dawn * 0.5}) blur(${dawn * 8}px)` : undefined,
        }}
      >
        {src ? (
          <Img
            src={src}
            style={{
              position: "absolute",
              left: 120,
              top: 70,
              width: W,
              height: H,
              objectFit: "cover",
              transform: `scale(${1.02 + push * 0.04})`,
            }}
          />
        ) : (
          <Moon x={W / 2 + 120} y={H / 2 + 20} r={150 + push * 20} t={t} />
        )}
      </div>
      {gate ? <Tap t={t} at={GATE - 0.06} x={W / 2} y={H / 2 + 6} r={70} /> : null}
      <Chip t={t} a={2.4} b={T.hero - 4.2} x={236} y={986} text="开场动画 · 实机画面" size={30} from="left" />
    </>
  );
};
