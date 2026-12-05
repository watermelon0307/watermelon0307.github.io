import React from "react";
import { Moon } from "../kit/Moon";
import { seq } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chars } from "../kit/Type";
import data from "../cap.gen.json";
import { E, clamp01, mix, prog, pulse, settle } from "../kit/time";
import { T } from "../schedule";
import { C, F, H, W } from "../theme";

const PREFERRED = [
  "chat-main",
  "home-1",
  "seq:music-demo@5.2",
  "call",
  "library",
  "moments",
  "memory",
  "letters",
  "diary",
  "seq:music-demo@10.4",
  "favorites",
  "create-preview",
  "mood",
  "seq:music-demo@6.9",
  "chat-profile",
  "letter-open",
  "home-2",
  "werewolf",
  "space",
  "themes",
];
/** 不進合照的畫面（授權提示、太像其他產品的外觀等） */
const SKIP = /lock|intro|gate|call-live2d|^music|mini|camera|read|pet|paint|wallet|connect|ledger|store$|\.full/;

const allNames = Object.keys((data as { stills: Record<string, unknown> }).stills);
const pick = (n: number) => {
  const out: string[] = [];
  // 「seq:片段名@秒」＝從逐格片段裡取一格（音樂那幾張用真帳號錄的畫面）
  for (const p of PREFERRED) if (p.startsWith("seq:") ? !!seq(p.slice(4).split("@")[0]) : allNames.includes(p)) out.push(p);
  for (const a of allNames) if (!out.includes(a) && !SKIP.test(a)) out.push(a);
  while (out.length < n && out.length > 0) out.push(out[out.length % Math.max(1, allNames.length)]);
  return out.slice(0, n);
};

type Orb = { name: string; ring: number; i: number; n: number };

/** 收尾：所有畫面繞著月亮飛出來「合照」，再一起收進月亮裡，最後落成標誌。 */
export const S7Finale: React.FC<{ t: number }> = ({ t }) => {
  const cx = W / 2;
  const cy = H / 2 - 30;
  const names = pick(16);
  const orbs: Orb[] = names.map((name, k) =>
    k < 6 ? { name, ring: 0, i: k, n: 6 } : { name, ring: 1, i: k - 6, n: 10 },
  );
  const lt = t - T.finale;
  const hush = prog(t, T.hush, T.logo - 0.25, E.inOut);
  const logoP = prog(t, T.logo, T.logo + 1.4, E.out);
  const flash = t >= T.logo ? Math.exp(-(t - T.logo) * 3.2) : 0;

  const items = orbs.map((o, k) => {
    const R = o.ring === 0 ? { rx: 560, ry: 150, w: 196, sp: 0.42 } : { rx: 900, ry: 250, w: 150, sp: -0.26 };
    const enter = settle(t, T.finale + 0.02 + k * 0.055, 1.1, 0.07);
    const exit = prog(t, T.hush + k * 0.045, T.hush + k * 0.045 + 1.5, E.in);
    const th = (o.i / o.n) * Math.PI * 2 + (o.ring ? 0.3 : 0) + lt * R.sp + exit * 2.6 * (o.ring ? -1 : 1);
    const rad = enter * (1 - exit);
    const depth = Math.sin(th); // >0 在月亮前
    const x = cx + Math.cos(th) * R.rx * rad;
    const y = cy + depth * R.ry * rad + (o.ring ? 10 : -6);
    const sc = (0.82 + 0.26 * (depth * 0.5 + 0.5)) * mix(0.15, 1, clamp01(enter)) * (1 - exit * 0.9);
    const op = clamp01(enter * 2) * (1 - prog(exit, 0.55, 1, E.lin));
    return { ...o, x, y, sc, op, depth, th, w: R.w };
  });
  const back = items.filter((i) => i.depth <= 0).sort((a, b) => a.depth - b.depth);
  const front = items.filter((i) => i.depth > 0).sort((a, b) => a.depth - b.depth);

  const moonR = mix(mix(96, 150, prog(t, T.finale, T.finale + 0.8, E.back)), 118, hush) * (1 + flash * 0.1) * (1 + pulse(t, 6) * 0.03 * (1 - hush));
  const moonY = mix(cy, 300, prog(t, T.hush + 1.2, T.logo + 0.6, E.inOut));

  const draw = (list: typeof items) =>
    list.map((it) => (
      <Phone
        key={it.ring + "-" + it.i}
        x={it.x}
        y={it.y}
        w={it.w}
        scale={it.sc}
        opacity={it.op}
        ry={-Math.cos(it.th) * 32}
        rx={6}
        rz={Math.cos(it.th) * 3}
        shadow={0.5}
        lit={0.55 + 0.45 * (it.depth * 0.5 + 0.5)}
      >
        {it.name.startsWith("seq:") ? (
          <Clip name={it.name.slice(4).split("@")[0]} at={Number(it.name.split("@")[1])} />
        ) : (
          <Shot name={it.name} />
        )}
      </Phone>
    ));

  const lineA = T.finale + 1.75;
  const fade = prog(t, T.end - 2.6, T.end - 0.5, E.inOut);
  return (
    <>
      {draw(back)}
      <Moon x={cx} y={moonY} r={moonR} t={t} glow={1 + flash * 2.4 + pulse(t, 5) * 0.25} />
      {draw(front)}

      {/* 高潮段的一句話 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 905,
          width: W,
          textAlign: "center",
          fontFamily: F.serif,
          fontWeight: 600,
          fontSize: 72,
          letterSpacing: "0.14em",
          color: C.ink,
          textShadow: "0 6px 36px rgba(3,6,14,0.8)",
        }}
      >
        <Chars text="所有陪伴，都住在这部手机里" t={t} a={lineA} b={T.hush - 0.15} stagger={0.045} />
      </div>

      {/* 白閃：最後一擊 */}
      {flash > 0.01 ? (
        <div
          style={{
            position: "absolute",
            left: cx - 1400,
            top: moonY - 1400,
            width: 2800,
            height: 2800,
            background: `radial-gradient(closest-side, rgba(220,232,255,${0.5 * flash}) 0%, rgba(174,200,245,${0.2 * flash}) 30%, rgba(174,200,245,0) 70%)`,
          }}
        />
      ) : null}

      {/* 標誌 */}
      {t >= T.logo - 0.1 ? (
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 452,
              width: W,
              textAlign: "center",
              fontFamily: F.latin,
              fontWeight: 500,
              fontSize: 168,
              lineHeight: 1,
              color: C.ink,
              letterSpacing: `${mix(0.7, 0.44, logoP)}em`,
              paddingLeft: `${mix(0.7, 0.44, logoP)}em`,
              boxSizing: "border-box",
              textShadow: "0 0 60px rgba(174,200,245,0.35)",
            }}
          >
            <Chars text="WARMTH" t={t} a={T.logo + 0.02} stagger={0.06} dur={1.1} rise={0.25} />
          </div>
          <div
            style={{
              position: "absolute",
              left: W / 2 - 150 * prog(t, T.logo + 0.5, T.logo + 1.6, E.out),
              top: 654,
              width: 300 * prog(t, T.logo + 0.5, T.logo + 1.6, E.out),
              height: 1.5,
              background: `linear-gradient(90deg, rgba(205,181,138,0), ${C.gold}, rgba(205,181,138,0))`,
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 684,
              width: W,
              textAlign: "center",
              fontFamily: F.serif,
              fontWeight: 600,
              fontSize: 76,
              letterSpacing: "0.9em",
              paddingLeft: "0.9em",
              boxSizing: "border-box",
              color: C.ink,
            }}
          >
            <Chars text="余温" t={t} a={T.logo + 0.55} stagger={0.14} dur={1.0} />
          </div>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 828,
              width: W,
              textAlign: "center",
              fontFamily: F.sans,
              fontWeight: 300,
              fontSize: 46,
              letterSpacing: "0.42em",
              paddingLeft: "0.42em",
              boxSizing: "border-box",
              color: C.mute,
            }}
          >
            <Chars text="万物沉眠 · 微光仍在" t={t} a={T.logo + 1.5} stagger={0.05} dur={0.9} />
          </div>
          {(() => {
            const up = prog(t, T.logo + 2.7, T.logo + 3.5, E.out);
            return (
              <div
                style={{
                  position: "absolute",
                  left: W / 2,
                  top: 966,
                  transform: `translate(-50%,-50%) translateY(${(1 - up) * 18}px)`,
                  opacity: up,
                  padding: "16px 44px",
                  borderRadius: 999,
                  fontFamily: F.mono,
                  fontSize: 36,
                  letterSpacing: "0.08em",
                  color: C.ink,
                  background: "linear-gradient(135deg, rgba(40,54,82,0.7), rgba(16,23,38,0.7))",
                  boxShadow: `inset 0 0 0 1.2px ${C.blue}77, 0 0 40px rgba(174,200,245,0.18)`,
                  whiteSpace: "nowrap",
                }}
              >
                watermelon0307.github.io
              </div>
            );
          })()}
        </div>
      ) : null}
      {fade > 0 ? (
        <div
          style={{
            position: "absolute",
            left: -W,
            top: -H,
            width: W * 3,
            height: H * 3,
            background: "#000",
            opacity: fade,
          }}
        />
      ) : null}
    </>
  );
};
