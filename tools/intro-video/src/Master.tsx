import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { Canvas, Stage } from "./kit/Canvas";
import { World, mixMood, mood, type Mood } from "./kit/World";
import { camSpeed, poseAt, type Stop } from "./kit/camera";
import { E, TimeCtx, prog, pulse } from "./kit/time";
import { P, T } from "./schedule";
import { VO_AT, VO_DUR } from "./scenes/S3Live";
import { S0Opening } from "./scenes/S0Opening";
import { S1Hero } from "./scenes/S1Hero";
import { S2Chat } from "./scenes/S2Chat";
import { S3Live } from "./scenes/S3Live";
import { S4Music } from "./scenes/S4Music";
import { S5Chars } from "./scenes/S5Chars";
import { S6Play } from "./scenes/S6Play";
import { S7Finale } from "./scenes/S7Finale";
import { C, DUR, F } from "./theme";

/** 鏡頭路線：每一幕一個停靠點，抵達時間都在小節線上。 */
const STOPS: Stop[] = [
  { id: "open", at: T.open, ...P.open, drift: { s: 0.03 } },
  { id: "hero", at: T.hero, ...P.hero, pre: 1.0, post: 0.45, dip: 0.05, drift: { s: 0.03, x: 24 } },
  { id: "chat", at: T.chat, ...P.chat, pre: 0.85, post: 0.4, dip: 0.14, drift: { s: 0.03, x: 20 } },
  { id: "live", at: T.live, ...P.live, pre: 0.8, post: 0.4, dip: 0.14, drift: { s: 0.035 } },
  { id: "music", at: T.music, ...P.music, pre: 0.8, post: 0.4, dip: 0.14, drift: { s: 0.03, x: 20 } },
  { id: "chars", at: T.chars, ...P.chars, pre: 0.8, post: 0.4, dip: 0.14, drift: { s: 0.03 } },
  { id: "play", at: T.play, ...P.play, pre: 0.8, post: 0.4, dip: 0.14, drift: { s: 0.025 } },
  { id: "finale", at: T.finale, ...P.finale, pre: 0.85, post: 0.45, dip: 0.3, drift: { s: 0.04 } },
];

/** 色彩狀態：每一幕一組光暈顏色，換幕時平滑過渡。 */
const MOODS: [number, Mood][] = [
  [T.open, mood("#7FA2E6", "#3F5FA8", "#AEC8F5", 0.55, "#0B1222")],
  [T.hero, mood("#AEC8F5", "#CDB58A", "#6E8FD8", 1, "#131B2B")],
  [T.chat, mood("#9CC0F2", "#8FD3CB", "#B9A8F0", 0.9, "#111A2B")],
  [T.live, mood("#CDB58A", "#E9B7C6", "#B48A5A", 1.05, "#1A1724")],
  [T.music, mood("#EBC864", "#8FD0C0", "#B9A25E", 1.0, "#16191A")],
  [T.chars, mood("#9ADBD2", "#AEC8F5", "#CDB58A", 0.95, "#0F1C28")],
  [T.play, mood("#E9B7C6", "#B9A8F0", "#9ADBD2", 1, "#171629")],
  [T.finale, mood("#AEC8F5", "#CDB58A", "#B9A8F0", 1.2, "#131B2B")],
  [T.logo, mood("#AEC8F5", "#6E8FD8", "#CDB58A", 0.8, "#0D1424")],
];

const moodAt = (t: number): Mood => {
  let m = MOODS[0][1];
  for (let i = 1; i < MOODS.length; i++) {
    const p = prog(t, MOODS[i][0] - 0.8, MOODS[i][0] + 0.7, E.inOut);
    if (p > 0) m = mixMood(m, MOODS[i][1], p);
  }
  return m;
};

const near = (t: number, a: number, b: number) => t > a - 1.4 && t < b + 1.0;

export const Master: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cam = poseAt(STOPS, t, DUR);
  const v = camSpeed(STOPS, t, DUR);
  return (
    <TimeCtx.Provider value={t}>
      <AbsoluteFill style={{ backgroundColor: "#000" }}>
        <World t={t} cam={cam} m={moodAt(t)} beatGlow={pulse(t)} />
        <Canvas cam={cam} blurX={Math.abs(v.vx) / 230} blurY={Math.abs(v.vy) / 230}>
          <Stage {...P.open} show={near(t, T.open, T.hero)}>
            <S0Opening t={t} />
          </Stage>
          <Stage {...P.hero} show={near(t, T.hero, T.chat)}>
            <S1Hero t={t} />
          </Stage>
          <Stage {...P.chat} show={near(t, T.chat, T.live)}>
            <S2Chat t={t} />
          </Stage>
          <Stage {...P.live} show={near(t, T.live, T.music)}>
            <S3Live t={t} />
          </Stage>
          <Stage {...P.music} show={near(t, T.music, T.chars)}>
            <S4Music t={t} />
          </Stage>
          <Stage {...P.chars} show={near(t, T.chars, T.play)}>
            <S5Chars t={t} />
          </Stage>
          <Stage {...P.play} show={near(t, T.play, T.finale)}>
            <S6Play t={t} />
          </Stage>
          <Stage {...P.finale} show={near(t, T.finale, T.end)}>
            <S7Finale t={t} />
          </Stage>
        </Canvas>
        {/* 角落的小標記：貫穿全片，開場與收尾時隱藏 */}
        {(() => {
          const o = prog(t, T.hero + 0.9, T.hero + 1.8, E.out) * (1 - prog(t, T.finale - 1.0, T.finale - 0.3, E.inOut));
          if (o <= 0.001) return null;
          return (
            <div
              style={{
                position: "absolute",
                left: 64,
                top: 46,
                display: "flex",
                alignItems: "center",
                gap: 16,
                opacity: o * 0.78,
                fontFamily: F.mono,
                fontSize: 22,
                letterSpacing: "0.42em",
                color: C.ink,
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 99,
                  background: "radial-gradient(circle at 36% 30%, #fff 0%, #c9d6ee 30%, #5f7299 70%, #1a2338 100%)",
                  boxShadow: "0 0 16px rgba(174,200,245,0.6)",
                }}
              />
              WARMTH
              <span style={{ fontFamily: F.serif, letterSpacing: "0.3em", color: C.mute, fontSize: 22 }}>余温</span>
            </div>
          );
        })()}
        {/* 配樂：宋知远開口時壓低，說完再回來 */}
        <Audio
          src={staticFile("audio/bgm.mp3")}
          volume={(f) => {
            const tt = f / fps;
            const duck = prog(tt, VO_AT - 0.45, VO_AT + 0.05, E.inOut) * (1 - prog(tt, VO_AT + VO_DUR + 0.1, VO_AT + VO_DUR + 0.9, E.inOut));
            return 1 - 0.66 * duck;
          }}
        />
        <Sequence from={Math.round(VO_AT * fps)} durationInFrames={Math.ceil((VO_DUR + 0.3) * fps)} layout="none">
          <Audio src={staticFile("audio/vo-call.mp3")} volume={1} />
        </Sequence>
        {/* 轉場的氣流聲：音量壓低，只是幫鏡頭移動加一點空氣感 */}
        {STOPS.slice(1).map((st) => (
          <Sequence key={st.id} from={Math.max(0, Math.round((st.at - 0.62) * fps))} durationInFrames={Math.round(1.2 * fps)} layout="none">
            <Audio src={staticFile("sfx/swoosh.wav")} volume={st.id === "finale" ? 0.34 : 0.22} />
          </Sequence>
        ))}
      </AbsoluteFill>
    </TimeCtx.Provider>
  );
};
