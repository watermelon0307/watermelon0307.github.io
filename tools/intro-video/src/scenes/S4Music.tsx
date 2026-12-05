import React from "react";
import { EQ, Glass, Vinyl } from "../kit/Bits";
import { seq, still } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, pulse, settle } from "../kit/time";
import { T } from "../schedule";
import { C, F, W } from "../theme";

// 站上自己的示範歌曲《余温》的歌詞
const LYRICS = ["杯子还有余温", "你刚刚还在", "窗外的灯一盏一盏", "替我们数着时间", "如果明天下雨", "我会记得带伞"];

/** 第 4 幕：音樂。唱片、歌詞、頻譜；離開頁面也繼續播。 */
export const S4Music: React.FC<{ t: number }> = ({ t }) => {
  const b32 = T.music;
  const b36 = bar(36);
  const out = T.chars;
  const beatP = pulse(t, 6);

  const enter = settle(t, b32 - 0.5, 1.2, 0.05);
  const toMini = prog(t, b36 - 0.4, b36 + 0.7, E.swift);
  const leave = prog(t, out - 0.75, out - 0.1, E.in);

  const vinylIn = settle(t, b32 - 0.2, 1.3, 0.06);
  const vx = mix(mix(780, 1170, vinylIn), 1355, toMini);
  const vy = mix(560, 250, toMini);
  const vr = mix(330, 58, toMini) * (1 + beatP * 0.012);

  const hasClip = !!seq("music-playing");
  const lyricStep = (t - (b32 + 0.9)) / ((b36 - b32 - 1.2) / LYRICS.length);
  const other = still("home-mini-music") ? "home-mini-music" : still("chat-list") ? "chat-list" : "chat-main";

  return (
    <>
      {/* 底部頻譜：跟著配樂的拍點跳 */}
      <div style={{ position: "absolute", left: 0, top: 800, width: W, opacity: 0.42 * clamp01(enter) * (1 - leave) }}>
        <EQ t={t} w={W} h={270} n={64} color={C.blue} color2={C.rose} />
      </div>

      <Phone
        x={mix(360, 600, enter)}
        y={556 + Math.sin(t * 1.1) * 5}
        w={430}
        ry={mix(30, 12, enter)}
        rx={4}
        rz={-1}
        opacity={clamp01(enter * 3) * (1 - leave)}
        tint={C.rose}
        glare={prog(t, b32 + 0.3, b32 + 1.7, E.inOut)}
      >
        {hasClip ? <Clip name="music-playing" at={t - (b32 - 0.5)} loop /> : <Shot name="music" />}
        {/* 切到別的頁面：音樂頁往下收，露出後面的頁面 */}
        {toMini > 0.001 ? (
          <div style={{ position: "absolute", left: 0, top: 0, transform: `translateY(${(1 - toMini) * 844}px)` }}>
            <Shot name={other} />
          </div>
        ) : null}
      </Phone>

      <Title
        t={t}
        a={b32 + 0.2}
        b={b36 - 0.55}
        x={1420}
        y={84}
        align="left"
        kicker="08 — MUSIC"
        lines={["一起听"]}
        size={108}
        accent={C.rose}
        width={460}
      />
      {/* 歌詞：一句一句往上滾 */}
      {LYRICS.map((ln, i) => {
        const d = i - lyricStep;
        const o = clamp01(1 - Math.abs(d) / 1.6) * prog(t, b32 + 0.8, b32 + 1.4, E.out) * (1 - prog(t, b36 - 0.7, b36 - 0.3, E.inOut));
        if (o <= 0.01) return null;
        const cur = clamp01(1 - Math.abs(d));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 1500,
              top: 600 + d * 92,
              fontFamily: F.serif,
              fontWeight: 600,
              fontSize: mix(40, 54, cur),
              letterSpacing: "0.1em",
              color: cur > 0.5 ? C.ink : C.mute,
              opacity: o,
              whiteSpace: "nowrap",
            }}
          >
            {ln}
          </div>
        );
      })}

      {/* 離開頁面也繼續播 */}
      <Title
        t={t}
        a={b36 + 0.15}
        b={out - 0.75}
        x={960}
        y={400}
        kicker="09 — KEEP PLAYING"
        lines={["离开页面", "音乐也不会停"]}
        sub="聊天、逛桌面，歌一直都在"
        size={96}
        accent={C.rose}
      />
      {(() => {
        const p = settle(t, b36 + 0.3, 0.9, 0.06);
        const o = clamp01(p * 2) * (1 - leave);
        if (o <= 0.001) return null;
        return (
          <Glass x={1560} y={mix(300, 250, clamp01(p))} w={560} h={150} r={75} opacity={o} tint={C.rose}>
            <div
              style={{
                position: "absolute",
                left: 190,
                top: 28,
                fontFamily: F.sans,
                fontWeight: 500,
                fontSize: 38,
                letterSpacing: "0.06em",
                color: C.ink,
              }}
            >
              正在播放
            </div>
            <div style={{ position: "absolute", left: 190, top: 86 }}>
              <EQ t={t} w={320} h={40} n={22} color={C.rose} color2={C.blue} mirror />
            </div>
          </Glass>
        );
      })()}
      <Vinyl
        x={vx}
        y={vy}
        r={vr}
        angle={t * 200}
        opacity={clamp01(vinylIn * 2) * (1 - leave)}
        tint={C.rose}
        label={
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "radial-gradient(circle at 42% 36%, #F8D3DE 0%, #E2A3BC 38%, #9C6C92 78%, #6B4A72 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: F.serif,
              fontWeight: 600,
              fontSize: vr * 0.16,
              letterSpacing: "0.2em",
              color: "rgba(255,255,255,0.92)",
            }}
          >
            余温
          </div>
        }
      />
      <Chip t={t} a={b36 + 1.3} b={out - 0.8} x={1100} y={920} text="后台播放" color={C.rose} />
      <Chip t={t} a={b36 + 1.45} b={out - 0.8} x={1370} y={920} text="歌词同步" />
      <Chip t={t} a={b36 + 1.6} b={out - 0.8} x={1670} y={920} text="和 TA 一起听" color={C.rose} />
    </>
  );
};
