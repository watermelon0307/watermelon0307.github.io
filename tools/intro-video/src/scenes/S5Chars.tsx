import React from "react";
import { still } from "../kit/cap";
import { Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, settle } from "../kit/time";
import roster from "../roster.gen.json";
import { T } from "../schedule";
import { C, F, H, W } from "../theme";

type R = { id: string; g: string; n: string; roman: string; s: string; color: string; color2: string; job: string; tags: string[] };
const ROSTER = roster as R[];

const CARD_W = 372;
const CARD_H = 128;
const GAP = 22;
const STEP = CARD_W + GAP;

const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** 把角色色往白色拉，跟淺色畫面協調（深色角色也不會變成一塊黑） */
const soft = (h: string, k: number) => {
  const [r, g, b] = hx(h).map((v) => Math.round(v + (255 - v) * k));
  return `rgb(${r},${g},${b})`;
};
const lum = (h: string) => {
  const [r, g, b] = hx(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

/** 橫式角色卡：頭像 + 名字 + 羅馬拼音 + 一個標籤 */
const Card: React.FC<{ c: R }> = ({ c }) => {
  const c1 = soft(c.color, 0.18);
  const c2 = soft(c.color2, 0.42);
  const lightAvatar = (lum(c.color) * 0.82 + 0.18 + lum(c.color2) * 0.58 + 0.42) / 2 > 0.8;
  const glyph = Array.from(c.n)[/^[A-Za-z]/.test(c.n) ? 0 : Math.max(0, Array.from(c.n).length - 1)];
  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        borderRadius: 30,
        background: "linear-gradient(155deg, rgba(255,255,255,0.9), rgba(246,249,253,0.68))",
        boxShadow: "inset 0 0 0 1.2px rgba(255,255,255,0.95), inset 0 1.5px 0 #fff, 0 14px 36px rgba(70,100,150,0.12)",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        gap: 22,
        padding: "0 24px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: -30,
          top: -40,
          width: 220,
          height: 200,
          background: `radial-gradient(closest-side, ${c.color}30, ${c.color}00)`,
        }}
      />
      <div
        style={{
          position: "relative",
          flex: "0 0 auto",
          width: 80,
          height: 80,
          borderRadius: 99,
          background: `linear-gradient(140deg, ${c1}, ${c2})`,
          boxShadow: `0 0 0 3px rgba(255,255,255,0.95), 0 8px 22px ${c.color}44`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: F.sans,
          fontWeight: 600,
          fontSize: 38,
          color: lightAvatar ? "#55627A" : "#fff",
        }}
      >
        {glyph}
      </div>
      <div style={{ position: "relative", minWidth: 0 }}>
        <div
          style={{
            fontFamily: F.sans,
            fontWeight: 600,
            fontSize: c.n.length > 8 ? 28 : 34,
            letterSpacing: "0.03em",
            color: C.ink,
            whiteSpace: "nowrap",
          }}
        >
          {c.n}
        </div>
        <div
          style={{
            marginTop: 2,
            fontFamily: F.latin,
            fontStyle: "italic",
            fontSize: 25,
            color: C.mute,
            whiteSpace: "nowrap",
          }}
        >
          {c.roman}
          {c.tags[0] ? (
            <span
              style={{
                marginLeft: 12,
                fontFamily: F.sans,
                fontStyle: "normal",
                fontSize: 19,
                letterSpacing: "0.06em",
                color: C.ink,
                padding: "3px 12px",
                borderRadius: 99,
                background: `${c.color}1F`,
                boxShadow: `inset 0 0 0 1px ${c.color}44`,
                verticalAlign: "3px",
              }}
            >
              {c.tags[0]}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const ROWS = 3;
const rows: R[][] = Array.from({ length: ROWS }, (_, r) => ROSTER.filter((_, i) => i % ROWS === r));

/** 第 5 幕：29 位官方角色的牆 → 自己建立角色 → 日記、來信、記憶都替你收好。 */
export const S5Chars: React.FC<{ t: number }> = ({ t }) => {
  const b40 = T.chars;
  const b44 = bar(44);
  const b46 = bar(46);
  const out = T.play;
  const lt = t - b40;

  const wallIn = prog(t, b40 - 0.6, b40 + 1.3, E.out);
  const wallBack = prog(t, b44 - 0.5, b44 + 0.7, E.swift);
  const leave = prog(t, out - 0.8, out - 0.1, E.in);

  // 模板手機上來時，牆退到景深後面（變淡、微微失焦）
  const focusOff = prog(t, bar(42) - 0.3, bar(42) + 0.7, E.inOut);
  const wallOpacity = clamp01(wallIn * 1.5) * (1 - wallBack) * (1 - leave) * mix(1, 0.5, focusOff);

  const createName = still("create") ? "create" : "chat-main";
  const tplName = still("create-templates") ? "create-templates" : "library";
  const libName = still("library") ? "library" : still("roster") ? "roster" : "chat-main";
  const life: [string[], string, string][] = [
    [["moments", "feed"], "动态", C.rose],
    [["diary", "mood"], "日记", C.gold],
    [["letters", "mail", "letter"], "来信", C.blue],
    [["memory", "memories"], "记忆", C.teal],
  ];
  const pickName = (cands: string[]) => cands.find((n) => still(n)) ?? cands[0];

  const createIn = settle(t, b44 - 0.25, 1.1, 0.05);
  const createOut = prog(t, b46 - 0.5, b46 + 0.3, E.swift);

  return (
    <>
      {/* 角色牆：三排橫式卡片，相鄰兩排往相反方向慢慢流動，兩端柔和淡出 */}
      <div
        style={{
          position: "absolute",
          left: -120,
          top: 0,
          width: W + 240,
          height: H,
          opacity: wallOpacity,
          WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)",
          maskImage: "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)",
          filter: focusOff > 0.01 ? `blur(${(focusOff * 5).toFixed(2)}px)` : undefined,
          transform: `scale(${mix(1, 0.96, focusOff)})`,
          transformOrigin: "50% 60%",
        }}
      >
        {rows.map((row, ri) => {
          const dir = ri % 2 === 0 ? -1 : 1;
          const L = row.length * STEP;
          const inP = settle(t, b40 - 0.5 + ri * 0.12, 1.4, 0.04);
          const off = (1 - clamp01(inP)) * 900 * -dir + lt * 38 * dir + ri * 150;
          const y = 512 + ri * (CARD_H + 26);
          return (
            <div key={ri} style={{ position: "absolute", left: 0, top: y, opacity: clamp01(inP * 2) }}>
              {[0, 1].map((rep) =>
                row.map((c, k) => {
                  const x = ((((k * STEP + off) % L) + L) % L) + (rep - 1) * L + 0;
                  const xx = x < -STEP ? x + 2 * L : x;
                  if (xx > W + 240 || xx < -STEP) return null;
                  return (
                    <div key={rep + "-" + c.id} style={{ position: "absolute", left: xx, top: 0 }}>
                      <Card c={c} />
                    </div>
                  );
                }),
              )}
            </div>
          );
        })}
      </div>
      <Title
        t={t}
        a={b40 + 0.2}
        b={b44 - 0.55}
        x={150}
        y={110}
        kicker="11 — CHARACTERS"
        en="twenty-nine, ready to meet you."
        lines={["29 位官方角色"]}
        sub="性格 · 作息 · 秘密 · 说话方式，各不相同"
        size={112}
        width={1200}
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
        kicker="12 — CREATE"
        en="or make your own."
        lines={["也可以亲手", "捏出你的 TA"]}
        sub="私人珍藏，或公开到角色库"
        size={108}
        accent={C.teal}
      />
      <Chip t={t} a={b44 + 1.0} b={b46 - 0.5} x={1130} y={1010} text="创建角色" color={C.teal} />
      <Chip t={t} a={b44 + 1.15} b={b46 - 0.5} x={1570} y={1010} text="角色库" color={C.gold} />

      {/* 日子裡的小事：四支手機一字排開 */}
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
        kicker="13 — EVERYDAY"
        en="the little things, kept for you."
        lines={["日子里的小事，都替你收好"]}
        size={78}
        width={1500}
        accent={C.rose}
      />
    </>
  );
};
