import React from "react";
import { Img } from "remotion";
import { seq, seqFrame } from "../kit/cap";
import { Moon } from "../kit/Moon";
import { Chip } from "../kit/Type";
import { E, prog } from "../kit/time";
import { T } from "../schedule";
import { H, W } from "../theme";

/** 片段從第幾秒開始用、播放速度（1 = 原速） */
export const OPEN = { start: 0, speed: 1 };

/** 第 0 幕：真實的開場動畫，滿版播放。 */
export const S0Opening: React.FC<{ t: number }> = ({ t }) => {
  const info = seq("opening-wide");
  const at = OPEN.start + t * OPEN.speed;
  const push = prog(t, 0, T.hero, E.lin);
  const fadeIn = prog(t, 0, 1.0, E.out);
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
            "radial-gradient(ellipse 62% 64% at 50% 48%, #000 62%, rgba(0,0,0,0.6) 82%, transparent 100%)",
          maskImage:
            "radial-gradient(ellipse 62% 64% at 50% 48%, #000 62%, rgba(0,0,0,0.6) 82%, transparent 100%)",
          opacity: fadeIn,
        }}
      >
        {info ? (
          <Img
            src={seqFrame(info, at)}
            style={{
              position: "absolute",
              left: 120,
              top: 70,
              width: W,
              height: H,
              objectFit: "cover",
              transform: `scale(${1.02 + push * 0.05})`,
            }}
          />
        ) : (
          <Moon x={W / 2 + 120} y={H / 2 + 20} r={150 + push * 20} t={t} />
        )}
      </div>
      <Chip t={t} a={2.2} b={T.hero - 2.4} x={236} y={980} text="开场动画 · 实机画面" size={30} from="left" />
    </>
  );
};
