import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { Canvas, Stage } from "./kit/Canvas";
import { World, mixMood, mood, type Mood } from "./kit/World";
import { camSpeed, poseAt, type Stop } from "./kit/camera";
import { E, TimeCtx, bar, prog, pulse } from "./kit/time";
import { P, T } from "./schedule";
import { VO_AT, VO_DUR } from "./scenes/S3Live";
import { VC_DELAY, VC_DUR } from "./scenes/S2Chat";

/** 聊天語音訊息開始出聲的時間（S2Chat 的語音卡在第 20 小節 +0.1 出現） */
const VC_AT = bar(20) + 0.1 + VC_DELAY;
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
  { id: "hero", at: T.hero, ...P.hero, pre: 1.25, post: 0.85, dip: 0.06, ease: E.glide, drift: { s: 0.03, x: 24 } },
  { id: "chat", at: T.chat, ...P.chat, pre: 1.05, post: 0.75, dip: 0.08, ease: E.glide, drift: { s: 0.03, x: 20 } },
  { id: "live", at: T.live, ...P.live, pre: 1.05, post: 0.75, dip: 0.08, ease: E.glide, drift: { s: 0.035 } },
  { id: "music", at: T.music, ...P.music, pre: 1.05, post: 0.75, dip: 0.08, ease: E.glide, drift: { s: 0.03, x: 20 } },
  { id: "chars", at: T.chars, ...P.chars, pre: 1.05, post: 0.75, dip: 0.08, ease: E.glide, drift: { s: 0.03 } },
  { id: "play", at: T.play, ...P.play, pre: 1.05, post: 0.75, dip: 0.08, ease: E.glide, drift: { s: 0.025 } },
  { id: "finale", at: T.finale, ...P.finale, pre: 1.1, post: 0.8, dip: 0.2, ease: E.glide, drift: { s: 0.04 } },
];

/** 色彩狀態：每一幕一組光暈顏色，換幕時平滑過渡。 */
const MOODS: [number, Mood][] = [
  [T.open, mood("#BFD4FA", "#F3D9C4", "#D9CCF5", 1, "#F3F7FC", 0)],
  [T.hero, mood("#BFD4FA", "#F3D9C4", "#D9CCF5", 1, "#F3F7FC")],
  [T.chat, mood("#C3DAF8", "#C8EDE6", "#DCD2F8", 1, "#F2F7FC")],
  [T.live, mood("#F6DCC8", "#F7D0DD", "#E3D6F2", 1, "#F8F5F7")],
  [T.music, mood("#F7E4AE", "#C2E9DF", "#F3DCBC", 1, "#F8F7F2")],
  [T.chars, mood("#C6EAE3", "#C9DBF8", "#F0DFC4", 1, "#F2F8F8")],
  [T.play, mood("#F7D2DF", "#DCD2F8", "#C8EBE4", 1, "#F7F4FA")],
  [T.finale, mood("#C9DBF8", "#F1DFC6", "#DDD2F8", 1.1, "#F3F6FC")],
  [T.logo, mood("#D2E1FA", "#BFD2F4", "#EFE2CC", 0.9, "#F5F8FC")],
];

/** 換幕時色彩過渡的時間窗；開場到第一幕特別長，像天慢慢亮起來 */
const moodWin = (i: number): [number, number] => (i === 1 ? [1.5, 1.0] : [1.1, 1.0]);

const moodAt = (t: number): Mood => {
  let m = MOODS[0][1];
  for (let i = 1; i < MOODS.length; i++) {
    const [w0, w1] = moodWin(i);
    const p = prog(t, MOODS[i][0] - w0, MOODS[i][0] + w1, E.inOut);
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
                fontFamily: F.en,
                fontWeight: 500,
                fontSize: 21,
                letterSpacing: "0.38em",
                color: C.ink,
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 99,
                  background: "radial-gradient(circle at 36% 30%, #fff 0%, #e4ecfa 34%, #a9bde0 72%, #8299c6 100%)",
                  boxShadow: "0 4px 14px rgba(74,120,208,0.3), inset 0 0 0 1px rgba(255,255,255,0.8)",
                }}
              />
              WARMTH
              <span style={{ fontFamily: F.sans, fontWeight: 500, letterSpacing: "0.3em", color: C.mute, fontSize: 21 }}>余温</span>
            </div>
          );
        })()}
        {/* 配樂：宋知远開口時（聊天語音、通話）壓低，說完再回來 */}
        <Audio
          src={staticFile("audio/bgm.mp3")}
          volume={(f) => {
            const tt = f / fps;
            const dk = (a: number, d: number) => prog(tt, a - 0.45, a + 0.05, E.inOut) * (1 - prog(tt, a + d + 0.1, a + d + 0.9, E.inOut));
            const duck = Math.max(dk(VO_AT, VO_DUR), dk(VC_AT, VC_DUR));
            return 1 - 0.66 * duck;
          }}
        />
        <Sequence from={Math.round(VC_AT * fps)} durationInFrames={Math.ceil((VC_DUR + 0.3) * fps)} layout="none">
          <Audio src={staticFile("audio/vo-chat.mp3")} volume={1} />
        </Sequence>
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
