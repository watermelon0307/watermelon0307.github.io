import React from "react";
import { EQ, Glass, Swipe, Tap, Vinyl } from "../kit/Bits";
import { seq, still } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chars, Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, pulse, settle } from "../kit/time";
import { T } from "../schedule";
import { C, F, W } from "../theme";

/** 逐格錄的實機片段 music-demo：第 0 格 = 影片 b32-0.6 秒（動作落點見 capture/motion/music-demo.js） */
const SONG = "人是猫";
const SINGER = "张卡斯 / 洛天依";
/** 這一幕的主色跟著專輯封面走（暖黃＋青綠） */
const AC = "#EBC864";
const AC2 = C.teal;

/** 第 4 幕：音樂（全程實機畫面）。左右滑選歌 → 搜歌 → 播放 → 立體／玻璃／封套／CD 墙 → 歌詞 → 離開頁面也繼續播。 */
export const S4Music: React.FC<{ t: number }> = ({ t }) => {
  const b32 = T.music;
  const b34 = bar(34);
  const b38 = bar(38);
  const out = T.chars;
  const beatP = pulse(t, 6);
  const clip0 = b32 - 0.6;
  // 動作時間（跟錄影腳本的 PLAN 一致）
  const tSwipe1 = b32 - 0.25;
  const tSwipe2 = b32 + 0.5;
  const tFocus = b32 + 1.2;
  const tPick = b32 + 2.75;
  const tOpen = b34 - 0.3;
  const tLyrics = b38;
  const tCollapse = b38 + 1.1;
  const tHome = b38 + 1.6;
  // 四種外觀：開始時間、選項在畫面上的位置、選項列捲動的方向（手指往哪邊滑）
  const LOOKS = [
    { label: "立体", at: tOpen + 0.2, x: 0, y: 0, dir: 0 },
    { label: "玻璃", at: bar(35), x: 320, y: 82, dir: -1 },
    { label: "封套", at: bar(36), x: 194, y: 82, dir: 1 },
    { label: "CD 墙", at: bar(37), x: 258, y: 82, dir: -1 },
  ];
  // 第一段右邊的三個步驟
  const STEPS = [
    { at: tSwipe1, k: "01", text: "左右滑，挑一首歌" },
    { at: tFocus, k: "02", text: "搜歌名、歌手、拼音" },
    { at: tPick, k: "03", text: "点一下，马上播" },
  ];

  const enter = settle(t, b32 - 0.5, 1.2, 0.05);
  const toLooks = prog(t, b34 - 0.45, b34 + 0.45, E.swift);
  const toEnd = prog(t, b38 - 0.3, b38 + 0.6, E.swift);
  const toMini = prog(t, tCollapse - 0.2, tCollapse + 0.6, E.swift);
  const leave = prog(t, out - 0.75, out - 0.1, E.in);

  const playing = prog(t, tPick, tPick + 0.5, E.out);
  const vinylIn = settle(t, tPick + 0.05, 1.1, 0.06);
  // 唱片：按下播放後從手機後面滑出來 → 換外觀時退到右下當背景 → 最後縮成小播放器上的小圓盤
  let vx = mix(760, 1120, vinylIn);
  let vy = 760;
  let vr = 250;
  vx = mix(vx, 1790, toLooks);
  vy = mix(vy, 1000, toLooks);
  vr = mix(vr, 360, toLooks);
  vx = mix(vx, 1355, toMini);
  vy = mix(vy, 250, toMini);
  vr = mix(vr, 58, toMini) * (1 + beatP * 0.012);

  const hasClip = !!seq("music-demo");
  let cur = 0;
  for (let k = 0; k < LOOKS.length; k++) if (t >= LOOKS[k].at - 0.05) cur = k;

  return (
    <>
      {/* 底部頻譜：開始播放後才跳起來 */}
      <div style={{ position: "absolute", left: 0, top: 800, width: W, opacity: 0.4 * playing * (1 - leave) }}>
        <EQ t={t} w={W} h={270} n={64} color={AC2} color2={AC} />
      </div>

      <Phone
        x={mix(360, 600, enter)}
        y={556 + Math.sin(t * 1.1) * 5}
        w={440}
        ry={mix(30, 11, enter)}
        rx={4}
        rz={-1}
        opacity={clamp01(enter * 3) * (1 - leave)}
        tint={AC}
        glare={prog(t, b32 + 0.3, b32 + 1.7, E.inOut)}
      >
        {hasClip ? <Clip name="music-demo" at={Math.max(0, t - clip0)} /> : <Shot name={still("music") ? "music" : "music-home"} />}
        {/* 手指：跟錄影時實際滑、實際點的位置一致 */}
        <Swipe t={t} at={tSwipe1} x0={300} y0={250} x1={120} y1={250} />
        <Swipe t={t} at={tSwipe2} x0={300} y0={250} x1={120} y1={250} />
        <Tap t={t} at={tFocus} x={180} y={94} r={40} color="#ffffff" />
        <Tap t={t} at={tPick} x={195} y={231} r={48} color="#ffffff" />
        <Tap t={t} at={tOpen} x={150} y={798} r={44} color="#ffffff" />
        {LOOKS.slice(1).map((l) => (
          <React.Fragment key={l.label}>
            <Swipe t={t} at={l.at - 28 / 60} dur={20 / 60} x0={195 - l.dir * 90} y0={82} x1={195 + l.dir * 90} y1={82} r={18} />
            <Tap t={t} at={l.at} x={l.x} y={l.y} r={38} color="#ffffff" />
          </React.Fragment>
        ))}
        <Tap t={t} at={tLyrics} x={53} y={722} r={40} color="#ffffff" />
        <Tap t={t} at={tCollapse} x={35} y={35} r={36} color="#ffffff" />
      </Phone>

      <Title
        t={t}
        a={b32 + 0.1}
        b={b34 - 0.6}
        x={1380}
        y={84}
        align="left"
        kicker="08 — MUSIC"
        lines={["一起听"]}
        size={108}
        accent={AC}
        width={460}
      />
      {/* 三個步驟：做到哪一步就亮哪一步 */}
      {STEPS.map((st, i) => {
        const p = settle(t, st.at - 0.1, 0.8, 0.05);
        const o = clamp01(p * 2) * (1 - prog(t, b34 - 0.75, b34 - 0.4, E.inOut));
        if (o <= 0.01) return null;
        const next = STEPS[i + 1];
        const on = !next || t < next.at - 0.1;
        return (
          <div
            key={st.k}
            style={{
              position: "absolute",
              left: mix(1410, 1350, clamp01(p)),
              top: 330 + i * 104,
              display: "flex",
              alignItems: "center",
              gap: 22,
              padding: "16px 34px 16px 22px",
              borderRadius: 99,
              background: on ? "rgba(235,200,100,0.16)" : "rgba(154,170,195,0.07)",
              border: `1.5px solid ${on ? "rgba(235,200,100,0.7)" : "rgba(154,170,195,0.22)"}`,
              opacity: o,
              whiteSpace: "nowrap",
            }}
          >
            <span style={{ fontFamily: F.mono, fontSize: 24, letterSpacing: "0.1em", color: on ? AC : C.mute }}>{st.k}</span>
            <span style={{ fontFamily: F.sans, fontWeight: 500, fontSize: 34, letterSpacing: "0.05em", color: on ? C.ink : C.mute }}>{st.text}</span>
          </div>
        );
      })}
      {/* 正在播放：歌名與演唱者 */}
      {(() => {
        const p = settle(t, tPick + 0.2, 0.9, 0.05);
        const o = clamp01(p * 2) * (1 - prog(t, b34 - 0.75, b34 - 0.4, E.inOut));
        if (o <= 0.01) return null;
        return (
          <div style={{ position: "absolute", left: 1366, top: mix(700, 672, clamp01(p)), opacity: o, whiteSpace: "nowrap" }}>
            <div style={{ fontFamily: F.mono, fontSize: 22, letterSpacing: "0.32em", color: AC }}>NOW PLAYING</div>
            <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 76, letterSpacing: "0.1em", color: C.ink, marginTop: 8 }}>{SONG}</div>
            <div style={{ fontFamily: F.sans, fontWeight: 400, fontSize: 30, letterSpacing: "0.12em", color: C.mute, marginTop: 4 }}>{SINGER}</div>
          </div>
        );
      })()}

      {/* 播放器外觀 */}
      <Title
        t={t}
        a={b34 - 0.1}
        b={b38 - 0.5}
        x={960}
        y={150}
        kicker="09 — PLAYER LOOKS"
        lines={["播放器外观", "一点就换"]}
        size={104}
        accent={AC}
      />
      {t > b34 - 0.3 && t < b38 - 0.3 ? (
        <div
          style={{
            position: "absolute",
            left: 966,
            top: 610,
            fontFamily: F.serif,
            fontWeight: 900,
            fontSize: 160,
            letterSpacing: "0.08em",
            lineHeight: 1,
            color: "transparent",
            WebkitTextStroke: `2.5px ${AC}`,
            opacity: prog(t, b34 - 0.2, b34 + 0.1, E.out) * (1 - prog(t, b38 - 0.6, b38 - 0.3, E.inOut)),
            whiteSpace: "nowrap",
          }}
        >
          <Chars key={cur} text={LOOKS[cur].label} t={t} a={Math.max(LOOKS[cur].at, b34 - 0.2)} stagger={0.03} dur={0.34} rise={0.35} />
        </div>
      ) : null}
      {/* 四種外觀的名字：播到哪一種就亮哪一種 */}
      {t > b34 - 0.2 && t < b38 ? (
        <div
          style={{
            position: "absolute",
            left: 972,
            top: 824,
            display: "flex",
            gap: 14,
            opacity: prog(t, b34 - 0.1, b34 + 0.3, E.out) * (1 - prog(t, b38 - 0.6, b38 - 0.3, E.inOut)),
          }}
        >
          {LOOKS.map((l, k) => {
            const on = k === cur;
            const hi = on ? prog(t, Math.max(l.at, b34 - 0.1), Math.max(l.at, b34 - 0.1) + 0.25, E.out) : 0;
            return (
              <div
                key={l.label}
                style={{
                  padding: "12px 30px",
                  borderRadius: 99,
                  fontFamily: F.sans,
                  fontWeight: 500,
                  fontSize: 32,
                  letterSpacing: "0.1em",
                  whiteSpace: "nowrap",
                  color: on ? "#1E1A10" : k < cur ? C.ink : C.mute,
                  background: on ? `rgba(235,200,100,${0.35 + 0.65 * hi})` : "rgba(154,170,195,0.10)",
                  border: `1.5px solid ${k <= cur ? "rgba(235,200,100,0.75)" : "rgba(154,170,195,0.28)"}`,
                }}
              >
                {l.label}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* 歌詞 → 離開頁面也繼續播 */}
      <Title
        t={t}
        a={b38 + 0.05}
        b={out - 0.75}
        x={960}
        y={400}
        kicker="10 — LYRICS · KEEP PLAYING"
        lines={["歌词跟着唱", "离开页面也不停"]}
        size={96}
        accent={AC}
      />
      {(() => {
        const p = settle(t, tCollapse + 0.1, 0.9, 0.06);
        const o = clamp01(p * 2) * (1 - leave);
        if (o <= 0.001) return null;
        return (
          <Glass x={1560} y={mix(300, 250, clamp01(p))} w={580} h={150} r={75} opacity={o} tint={AC}>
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
                whiteSpace: "nowrap",
              }}
            >
              正在播放 · {SONG}
            </div>
            <div style={{ position: "absolute", left: 190, top: 86 }}>
              <EQ t={t} w={330} h={40} n={22} color={AC} color2={AC2} mirror />
            </div>
          </Glass>
        );
      })()}
      <Vinyl
        x={vx}
        y={vy}
        r={vr}
        angle={t * 200}
        opacity={clamp01(vinylIn * 2) * (1 - leave) * mix(1, 0.38, toLooks * (1 - toMini)) * mix(1, 0.0, toEnd * (1 - toMini))}
        tint={AC}
        label={
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "radial-gradient(circle at 42% 36%, #FFF1B8 0%, #EBC864 40%, #6FBFAE 80%, #3E7F78 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: F.serif,
              fontWeight: 600,
              fontSize: vr * 0.16,
              letterSpacing: "0.2em",
              color: "rgba(30,26,16,0.82)",
            }}
          >
            {SONG}
          </div>
        }
      />
      <Chip t={t} a={b38 + 0.45} b={out - 0.8} x={1090} y={730} text="歌词同步" color={AC} />
      <Chip t={t} a={tCollapse + 0.15} b={out - 0.8} x={1370} y={730} text="迷你播放器" />
      <Chip t={t} a={tHome + 0.5} b={out - 0.8} x={1090} y={830} text="后台播放" color={AC} />
      <Chip t={t} a={tHome + 0.65} b={out - 0.8} x={1400} y={830} text="和 TA 一起听" />
    </>
  );
};
