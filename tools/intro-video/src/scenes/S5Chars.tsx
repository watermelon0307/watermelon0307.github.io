import React from "react";
import { still } from "../kit/cap";
import { Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, settle } from "../kit/time";
import roster from "../roster.gen.json";
import { T } from "../schedule";
import { C, F } from "../theme";

type R = { id: string; g: string; n: string; roman: string; s: string; color: string; color2: string; job: string; tags: string[] };
const ROSTER = roster as R[];

const CARD_W = 300;
const CARD_H = 372;
const GAP = 26;

const Card: React.FC<{ c: R; glow?: number }> = ({ c, glow = 0 }) => (
  <div
    style={{
      width: CARD_W,
      height: CARD_H,
      borderRadius: 34,
      background: "linear-gradient(150deg, rgba(40,53,82,0.94), rgba(14,20,34,0.96))",
      boxShadow: `inset 0 0 0 1.3px ${c.color}${glow > 0.5 ? "cc" : "55"}, inset 0 1.5px 0 rgba(255,255,255,0.16), 0 20px 50px rgba(2,5,12,0.5)`,
      position: "relative",
      overflow: "hidden",
    }}
  >
    <div
      style={{
        position: "absolute",
        left: -40,
        top: -60,
        width: 380,
        height: 260,
        background: `radial-gradient(closest-side, ${c.color}44, ${c.color}00)`,
      }}
    />
    <div
      style={{
        position: "absolute",
        left: 86,
        top: 34,
        width: 128,
        height: 128,
        borderRadius: 99,
        background: `linear-gradient(140deg, ${c.color}, ${c.color2})`,
        boxShadow: `0 0 0 3px rgba(255,255,255,0.16), 0 10px 34px ${c.color}55`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: F.serif,
        fontWeight: 600,
        fontSize: 62,
        color: "#fff",
        textShadow: "0 2px 10px rgba(0,0,0,0.35)",
      }}
    >
      {Array.from(c.n)[/^[A-Za-z]/.test(c.n) ? 0 : Math.max(0, Array.from(c.n).length - 1)]}
    </div>
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 184,
        width: CARD_W,
        textAlign: "center",
        fontFamily: F.serif,
        fontWeight: 600,
        fontSize: c.n.length > 8 ? 32 : 42,
        letterSpacing: "0.08em",
        color: C.ink,
        whiteSpace: "nowrap",
      }}
    >
      {c.n}
    </div>
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 246,
        width: CARD_W,
        textAlign: "center",
        fontFamily: F.latin,
        fontStyle: "italic",
        fontSize: 26,
        letterSpacing: "0.06em",
        color: C.mute,
        whiteSpace: "nowrap",
      }}
    >
      {c.roman}
    </div>
    <div style={{ position: "absolute", left: 0, top: 298, width: CARD_W, display: "flex", justifyContent: "center", gap: 10 }}>
      {c.tags.slice(0, 2).map((tg) => (
        <span
          key={tg}
          style={{
            fontFamily: F.sans,
            fontSize: 24,
            letterSpacing: "0.08em",
            color: C.ink,
            padding: "6px 16px",
            borderRadius: 99,
            background: `${c.color}33`,
            boxShadow: `inset 0 0 0 1px ${c.color}66`,
            whiteSpace: "nowrap",
          }}
        >
          {tg}
        </span>
      ))}
    </div>
  </div>
);

const COLS = 5;
const columns: R[][] = Array.from({ length: COLS }, (_, c) => ROSTER.filter((_, i) => i % COLS === c));

/** 第 5 幕：29 位官方角色的牆 → 自己建立角色 → TA 有自己的生活。 */
export const S5Chars: React.FC<{ t: number }> = ({ t }) => {
  const b40 = T.chars;
  const b44 = bar(44);
  const b46 = bar(46);
  const out = T.play;
  const lt = t - b40;

  const wallIn = prog(t, b40 - 0.6, b40 + 1.3, E.out);
  const wallBack = prog(t, b44 - 0.5, b44 + 0.7, E.swift);
  const leave = prog(t, out - 0.8, out - 0.1, E.in);

  const colH = (n: number) => n * (CARD_H + GAP);
  const wallOpacity = clamp01(wallIn * 1.5) * mix(1, 0.22, wallBack) * (1 - leave) * mix(1, 0.62, prog(t, bar(42) - 0.2, bar(42) + 0.8, E.inOut));

  const createName = still("create") ? "create" : "chat-main";
  const tplName = still("create-templates") ? "create-templates" : "library";
  const libName = still("library") ? "library" : still("roster") ? "roster" : "chat-main";
  const life: [string[], string, string][] = [
    [["moments", "feed"], "朋友圈", C.rose],
    [["diary", "mood"], "日记", C.gold],
    [["letters", "mail", "letter"], "来信", C.blue],
    [["memory", "memories"], "记忆", C.teal],
  ];
  const pickName = (cands: string[]) => cands.find((n) => still(n)) ?? cands[0];

  const createIn = settle(t, b44 - 0.25, 1.1, 0.05);
  const createOut = prog(t, b46 - 0.5, b46 + 0.3, E.swift);

  return (
    <>
      {/* 角色牆：五欄卡片，相鄰兩欄往相反方向慢慢滾動 */}
      <div
        style={{
          position: "absolute",
          left: mix(1060, 1010, wallIn),
          top: -260,
          width: COLS * (CARD_W + GAP),
          height: 1700,
          opacity: wallOpacity,
          perspective: 2400,
          transform: `scale(${mix(1.0, 0.8, wallBack)})`,
          transformOrigin: "20% 50%",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `rotateX(${mix(26, 14, wallIn)}deg) rotateY(${mix(-30, -16, wallIn)}deg) rotateZ(${mix(10, 5, wallIn)}deg)`,
            transformStyle: "preserve-3d",
          }}
        >
          {columns.map((col, ci) => {
            const dir = ci % 2 === 0 ? -1 : 1;
            const h = colH(col.length);
            const base = (1 - wallIn) * 520 * dir + lt * 46 * dir + ci * 90;
            return (
              <div key={ci} style={{ position: "absolute", left: ci * (CARD_W + GAP), top: 0 }}>
                {[0, 1, 2].map((rep) =>
                  col.map((c, ri) => {
                    const y = ((((ri * (CARD_H + GAP) + base) % h) + h) % h) + (rep - 1) * h + 300;
                    if (y < -CARD_H - 40 || y > 1740) return null;
                    return (
                      <div key={rep + "-" + c.id} style={{ position: "absolute", left: 0, top: y }}>
                        <Card c={c} />
                      </div>
                    );
                  }),
                )}
              </div>
            );
          })}
        </div>
      </div>
      {/* 左側漸層，讓標題壓得住牆面 */}
      <div
        style={{
          position: "absolute",
          left: -200,
          top: -200,
          width: 1300,
          height: 1500,
          background: "linear-gradient(90deg, rgba(6,10,19,0.98) 0%, rgba(6,10,19,0.96) 62%, rgba(6,10,19,0.6) 80%, rgba(6,10,19,0) 100%)",
          opacity: clamp01(wallIn * 1.5) * (1 - wallBack) * (1 - leave),
        }}
      />
      <Title
        t={t}
        a={b40 + 0.2}
        b={b44 - 0.55}
        x={150}
        y={290}
        kicker="10 — CHARACTERS"
        lines={["29 位", "官方角色"]}
        sub={["每一位，都有完整的人生", "性格 · 作息 · 秘密 · 说话方式"]}
        size={132}
        accent={C.teal}
      />

      {/* App 裡的官方角色模板清單 */}
      {(() => {
        const p = settle(t, bar(42) - 0.2, 1.1, 0.05);
        const q = prog(t, b44 - 0.55, b44 + 0.15, E.swift);
        const o = clamp01(p * 3) * (1 - prog(q, 0.5, 1, E.lin));
        return (
          <Phone
            x={mix(2150, 1560, p) + q * 700}
            y={566 + Math.sin(t * 1.1) * 5}
            w={400}
            ry={mix(-44, -16, p)}
            rx={4}
            opacity={o}
            tint={C.teal}
            glare={prog(t, bar(42) + 0.3, bar(42) + 1.5, E.inOut)}
          >
            <Shot name={tplName} />
          </Phone>
        );
      })()}
      <Chip t={t} a={bar(42) + 0.9} b={b44 - 0.55} x={1100} y={960} text="角色模板 · 挑一位就能开始" color={C.teal} />

      {/* 自己建立角色：私人 / 公開到角色庫 */}
      <Phone
        x={mix(1700, 1130, createIn) - createOut * 900}
        y={556 + Math.sin(t * 1.1) * 5}
        w={400}
        ry={mix(-40, -14, createIn)}
        rx={4}
        opacity={clamp01(createIn * 3) * (1 - prog(createOut, 0.6, 1, E.lin))}
        tint={C.teal}
      >
        <Shot name={createName} />
      </Phone>
      <Phone
        x={mix(2200, 1570, settle(t, b44 - 0.1, 1.1, 0.05)) - createOut * 900}
        y={590 + Math.sin(t * 1.1 + 1) * 5}
        w={360}
        ry={mix(-46, -22, createIn)}
        rx={4}
        opacity={clamp01(createIn * 3) * (1 - prog(createOut, 0.6, 1, E.lin))}
        lit={0.9}
        tint={C.teal}
      >
        <Shot name={libName} />
      </Phone>
      <Title
        t={t}
        a={b44 + 0.15}
        b={b46 - 0.5}
        x={150}
        y={300}
        kicker="11 — CREATE"
        lines={["也可以亲手", "捏出你的 TA"]}
        sub="私人珍藏，或公开到角色库"
        size={108}
        accent={C.teal}
      />
      <Chip t={t} a={b44 + 1.0} b={b46 - 0.5} x={1130} y={1010} text="创建角色" color={C.teal} />
      <Chip t={t} a={b44 + 1.15} b={b46 - 0.5} x={1570} y={1010} text="角色库" color={C.gold} />

      {/* TA 有自己的生活：四支手機一字排開 */}
      {life.map(([cands, label, color], i) => {
        const p = settle(t, b46 - 0.15 + i * 0.09, 1.0, 0.06);
        const o = clamp01(p * 2.5) * (1 - leave);
        const x = 330 + i * 420;
        return (
          <React.Fragment key={label}>
            <Phone
              x={x}
              y={mix(1500, 600, p) + Math.sin(t * 1.1 + i) * 5 - leave * 200 * (i + 1) * 0.3}
              w={300}
              ry={(1.5 - i) * 7}
              rx={mix(30, 5, clamp01(p))}
              opacity={o}
              tint={color}
              shadow={0.8}
            >
              <Shot name={pickName(cands)} />
            </Phone>
            <Chip t={t} a={b46 + 0.55 + i * 0.09} b={out - 0.85} x={x} y={1000} text={label} color={color} size={36} />
          </React.Fragment>
        );
      })}
      <Title
        t={t}
        a={b46 + 0.15}
        b={out - 0.8}
        x={960}
        y={24}
        align="center"
        kicker="12 — THEIR LIFE"
        lines={["TA 有自己的生活"]}
        size={78}
        width={1500}
        accent={C.rose}
      />
    </>
  );
};
