import React from "react";
import { Img, staticFile } from "remotion";
import { Tap } from "../kit/Bits";
import { layout, seq, still } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, settle } from "../kit/time";
import { T } from "../schedule";
import { C } from "../theme";

/** 第 1 幕：手機升起 → 介面一層層浮起 → 滑動桌面 → 三支手機展開。 */
export const S1Hero: React.FC<{ t: number }> = ({ t }) => {
  const b8 = T.hero;
  const b10 = bar(10);
  const b12 = bar(12);
  const b14 = bar(14);
  const out = T.chat;

  // 主手機的姿態：升起 → 側身拆層 → 轉正 → 退到中間偏右
  const rise = settle(t, b8 - 0.55, 1.35, 0.05);
  const toSide = prog(t, b10 - 0.35, b10 + 0.75, E.swift);
  const toFront = prog(t, b12 - 0.4, b12 + 0.7, E.swift);
  const toFan = prog(t, b14 - 0.35, b14 + 0.75, E.swift);
  const lift = prog(t, b10 - 0.1, b10 + 0.9, E.out) * (1 - prog(t, b12 - 0.55, b12 + 0.25, E.inOut));

  const w = 430;
  let x = 1330;
  let y = mix(560 + 1100, 556, rise);
  let rx = mix(58, 7, rise);
  let ry = mix(-46, -17, rise);
  let rz = mix(-10, 1.5, rise);
  let sc = 1;
  // 側身拆層
  x = mix(x, 1180, toSide);
  rx = mix(rx, 16, toSide);
  ry = mix(ry, -42, toSide);
  rz = mix(rz, 6, toSide);
  sc = mix(sc, 0.9, toSide);
  // 轉正
  x = mix(x, 1300, toFront);
  rx = mix(rx, 3, toFront);
  ry = mix(ry, -8, toFront);
  rz = mix(rz, 0, toFront);
  sc = mix(sc, 1, toFront);
  // 三機展開：主機置中
  x = mix(x, 960, toFan);
  ry = mix(ry, 0, toFan);
  rx = mix(rx, 4, toFan);
  sc = mix(sc, 0.92, toFan);
  y += Math.sin(t * 1.1) * 5;

  const lit = prog(t, b8 + 0.1, b8 + 0.75, E.out);
  const els = layout("home-1").filter((e) => e.file);
  const hasSwipe = !!seq("home-swipe");
  const swipeAt = t - (b12 + 0.35);

  // 兩側副機
  const side = (dir: -1 | 1, name: string, delay: number) => {
    const p = settle(t, b14 - 0.1 + delay, 1.1, 0.05);
    if (p <= 0.001) return null;
    return (
      <Phone
        x={mix(960, 960 + dir * 470, p)}
        y={mix(590, 600, p) + Math.sin(t * 1.1 + dir) * 5}
        w={360}
        ry={mix(0, -dir * 26, p)}
        rx={5}
        rz={dir * 2 * p}
        scale={mix(0.7, 0.96, clamp01(p))}
        opacity={clamp01(p * 2.2)}
        lit={0.86}
        shadow={0.8}
      >
        <Shot name={name} />
      </Phone>
    );
  };
  const sideL = still("lock") ? "lock" : still("home-2") ? "home-2" : "home-1";
  const sideR = still("home-2") ? "home-2" : still("home-3") ? "home-3" : "home-1";

  // 桌面第二頁滑入（沒有錄到滑動片段時的備案）
  const slide = prog(t, b12 + 0.5, b12 + 1.35, E.swift) * (1 - prog(t, b14 - 0.9, b14 - 0.1, E.swift));

  return (
    <>
      <Title
        t={t}
        a={b8 + 0.2}
        b={b10 - 0.45}
        x={170}
        y={318}
        kicker="WARMTH OS"
        lines={["你的 AI", "梦境手机"]}
        sub="把想念的人，装进一部手机"
        size={128}
      />
      <Title
        t={t}
        a={b10 + 0.1}
        b={b12 - 0.5}
        x={170}
        y={340}
        kicker="01 — INTERFACE"
        lines={["每一层界面", "都可以是你的"]}
        sub="小组件 · 图标 · 壁纸 · 字体，自由更换"
        size={104}
      />
      <Title
        t={t}
        a={b12 + 0.1}
        b={b14 - 0.45}
        x={170}
        y={340}
        kicker="02 — HOME"
        lines={["一个桌面", "装下所有日常"]}
        sub="三页桌面，三十多个应用"
        size={104}
      />

      {side(-1, sideL, 0)}
      {side(1, sideR, 0.09)}

      <Phone
        x={x}
        y={y}
        w={w}
        rx={rx}
        ry={ry}
        rz={rz}
        scale={sc}
        lit={lit}
        glare={prog(t, b8 + 0.5, b8 + 1.9, E.inOut)}
        over={
          lift > 0.002
            ? els.map((e, i) => {
                const zBase = e.kind === "dock" ? 120 : e.kind === "widget" ? 80 : e.kind === "icon" ? 150 : 50;
                const z = zBase * lift * (1 + (i % 3) * 0.12);
                return (
                  <Img
                    key={e.id}
                    src={staticFile(e.file as string)}
                    style={{
                      position: "absolute",
                      left: e.rect.x,
                      top: e.rect.y,
                      width: e.rect.w,
                      height: e.rect.h,
                      transform: `translateZ(${z.toFixed(2)}px)`,
                      opacity: clamp01(lift * 3),
                      borderRadius: e.radius,
                      boxShadow: `0 ${10 * lift}px ${30 * lift}px rgba(10,18,36,${0.35 * lift})`,
                    }}
                  />
                );
              })
            : null
        }
      >
        {hasSwipe && swipeAt > 0 && t < b14 + 0.2 ? <Clip name="home-swipe" at={swipeAt} /> : <Shot name="home-1" />}
        {!hasSwipe && slide > 0.001 && still("home-2") ? (
          <div style={{ position: "absolute", left: 0, top: 0, transform: `translateX(${(1 - slide) * 390}px)` }}>
            <Shot name="home-2" />
          </div>
        ) : null}
        {lift > 0.002 ? (
          <div style={{ position: "absolute", inset: 0, background: "rgba(8,14,28,0.5)", opacity: lift }} />
        ) : null}
        <Tap t={t} at={out - 0.95} x={62} y={756} color="#5B7CC0" />
      </Phone>

      {/* 拆層時的標註 */}
      <Chip t={t} a={b10 + 0.45} b={b12 - 0.6} x={1560} y={300} text="桌面小组件" from="right" />
      <Chip t={t} a={b10 + 0.6} b={b12 - 0.55} x={1610} y={560} text="应用图标" color={C.gold} from="right" />
      <Chip t={t} a={b10 + 0.75} b={b12 - 0.5} x={1540} y={850} text="Dock 栏" from="right" />

      {/* 三機展開時的一句話 */}
      <Title
        t={t}
        a={b14 + 0.25}
        b={out - 0.75}
        x={960}
        y={38}
        align="center"
        lines={["锁屏 · 桌面 · 应用"]}
        size={62}
        width={1400}
      />
    </>
  );
};
