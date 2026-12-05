import React from "react";
import { Bubble, Glass, Tap, Wave } from "../kit/Bits";
import { seq } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chip, Title } from "../kit/Type";
import { E, bar, clamp01, mix, prog, settle } from "../kit/time";
import { T } from "../schedule";
import { C, F } from "../theme";
import VC from "../vo-chat.gen.json";

/** 聊天語音訊息：手指點下語音條之後多久開始出聲（影片時間 = 語音卡出現 + 這個） */
export const VC_DELAY = 0.45;
export const VC_DUR: number = VC.duration;

/** 第 2 幕：聊天。放大的對話氣泡 → 每句話都能聽 → 長按收藏。 */
export const S2Chat: React.FC<{ t: number }> = ({ t }) => {
  const b16 = T.chat;
  const b20 = bar(20);
  const b22 = bar(22);
  const out = T.live;
  const float = Math.sin(t * 1.05) * 5;

  const enter = settle(t, b16 - 0.5, 1.2, 0.04);
  const px = mix(430, 520, enter);
  const hasIn = !!seq("home-to-chat");
  const clipAt = t - (b16 - 0.5);
  const clipLen = seq("home-to-chat") ? (seq("home-to-chat")!.frames - 1) / 60 : 0;

  // 語音卡
  const va = b20 + 0.1;
  const vIn = settle(t, va, 0.9, 0.05);
  const vOut = prog(t, b22 - 0.45, b22 - 0.05, E.inOut);
  const vcAt = va + VC_DELAY; // 語音實際開始的時間
  const vct = t - vcAt;
  const head = clamp01(vct / VC_DUR);
  const vcLevel = vct >= 0 && vct <= VC_DUR ? (VC.env[Math.min(VC.env.length - 1, Math.round(vct * 60))] ?? 0) : 0;

  // 長按收藏
  const la = b22 + 0.2;
  const hold = prog(t, la, la + 0.6, E.lin);
  const menu = settle(t, la + 0.6, 0.6, 0.08);
  const picked = prog(t, la + 1.5, la + 1.75, E.out);
  const fly = prog(t, la + 1.7, la + 2.5, E.swift);

  return (
    <>
      <Phone
        x={px}
        y={556 + float}
        w={430}
        ry={mix(26, 13, enter)}
        rx={4}
        rz={-1}
        opacity={clamp01(enter * 3)}
        glare={prog(t, b16 + 0.2, b16 + 1.6, E.inOut)}
      >
        {hasIn && clipAt < clipLen ? <Clip name="home-to-chat" at={Math.max(0, clipAt)} /> : <Shot name="chat-main" />}
        {/* 長按時畫面變暗、被按的那一則微微縮小 */}
        {t > la ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(10,16,30,0.32)",
              opacity: clamp01(menu) * (1 - prog(t, out - 0.9, out - 0.5, E.lin)),
            }}
          />
        ) : null}
        <Tap t={t} at={va + 0.15} x={68} y={315} r={40} color="#5B7CC0" />
        <Tap t={t} at={la + 0.3} x={170} y={392} r={54} color="#5B7CC0" />
      </Phone>

      <Title
        t={t}
        a={b16 + 0.15}
        b={b20 - 0.5}
        x={1010}
        y={96}
        kicker="03 — CHAT"
        en="witty, and gentle with you."
        lines={["会接梗，也会心疼你"]}
        size={84}
        width={860}
      />
      <Bubble t={t} a={bar(17) + 0.2} b={b20 - 0.55} x={1010} y={380} typing={0.75} text="要看照片吗？我可以考虑收费。" />
      <Bubble t={t} a={bar(18) + 0.1} b={b20 - 0.5} x={1840} y={520} me text="收费多少" />
      <Bubble
        t={t}
        a={bar(18) + 0.95}
        b={b20 - 0.45}
        x={1010}
        y={660}
        typing={0.8}
        maxW={800}
        text="一句“今天也辛苦了”。说给你自己听的那种。"
      />
      <Chip t={t} a={bar(19) + 0.75} b={b20 - 0.5} x={1500} y={946} text="长期记忆 · 越聊越懂你" color={C.gold} />

      {/* 每句話都聽得見 */}
      <Title
        t={t}
        a={b20 + 0.05}
        b={b22 - 0.5}
        x={1010}
        y={96}
        kicker="04 — VOICE"
        en="hear every word."
        lines={["每句话，都听得见"]}
        size={84}
        width={860}
      />
      <Glass
        x={1410}
        y={mix(620, 580, vIn)}
        w={800}
        h={470}
        r={40}
        opacity={clamp01(vIn * 2) * (1 - vOut)}
        scale={mix(0.9, 1, clamp01(vIn))}
      >
        <div
          style={{
            position: "absolute",
            left: 52,
            top: 34,
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontFamily: F.sans,
            fontSize: 34,
            letterSpacing: "0.08em",
            color: C.mute,
          }}
        >
          <span
            style={{
              width: 54,
              height: 54,
              borderRadius: 99,
              background: "linear-gradient(140deg, #E8D5B0, #9C8358)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: F.sans,
              fontWeight: 600,
              fontSize: 28,
              color: "#fff",
            }}
          >
            宋
          </span>
          宋知远 · 语音消息
        </div>
        <div style={{ position: "absolute", left: 48, top: 118, display: "flex", alignItems: "center", gap: 34 }}>
          <div
            style={{
              width: 104,
              height: 104,
              borderRadius: 99,
              background: `linear-gradient(135deg, #8FB2EE, ${C.blue})`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 12px 34px rgba(74,120,208,0.35)",
            }}
          >
            <div style={{ display: "flex", gap: 12 }}>
              <div style={{ width: 11, height: 38, borderRadius: 4, background: "#FFFFFF" }} />
              <div style={{ width: 11, height: 38, borderRadius: 4, background: "#FFFFFF" }} />
            </div>
          </div>
          <Wave t={t} w={540} h={104} n={34} head={head} seed={4} level={0.35 + 0.65 * vcLevel} />
        </div>
        {/* 說到哪個字就亮哪個字（ElevenLabs 回的逐字時間） */}
        <div
          style={{
            position: "absolute",
            left: 52,
            top: 290,
            fontFamily: F.sans,
            fontWeight: 500,
            fontSize: 56,
            letterSpacing: "0.08em",
            color: C.ink,
            whiteSpace: "nowrap",
            opacity: prog(t, vcAt - 0.25, vcAt + 0.1, E.out),
          }}
        >
          {(VC.chars as string[]).map((c, i) => (
            <span key={i} style={{ opacity: 0.25 + 0.75 * prog(vct, VC.starts[i] - 0.04, VC.starts[i] + 0.12, E.out) }}>
              {c}
            </span>
          ))}
        </div>
      </Glass>
      <Chip t={t} a={va + 1.0} b={b22 - 0.5} x={1150} y={930} text="真人声线" />
      <Chip t={t} a={va + 1.15} b={b22 - 0.5} x={1420} y={930} text="点一下就播" color={C.gold} />
      <Chip t={t} a={va + 1.3} b={b22 - 0.5} x={1690} y={930} text="自动播放" />

      {/* 長按收藏 */}
      <Title
        t={t}
        a={b22 + 0.05}
        b={out - 0.75}
        x={1010}
        y={96}
        kicker="05 — KEEP"
        en="hold on to this moment."
        lines={["长按，收藏这一刻"]}
        size={84}
        width={860}
      />
      {(() => {
        const o = clamp01(menu * 2) * (1 - prog(t, out - 1.0, out - 0.65, E.inOut));
        if (o <= 0.001) return null;
        const item = (label: string, icon: string, on: number, top: number) => (
          <div
            style={{
              position: "absolute",
              left: 22,
              top,
              width: 516,
              height: 104,
              borderRadius: 26,
              background: `rgba(74,120,208,${0.1 * on})`,
              display: "flex",
              alignItems: "center",
              gap: 30,
              paddingLeft: 36,
              boxSizing: "border-box",
              fontFamily: F.sans,
              fontSize: 46,
              letterSpacing: "0.1em",
              color: C.ink,
            }}
          >
            <span style={{ color: mixColor(on), fontSize: 50, width: 56, textAlign: "center" }}>{icon}</span>
            {label}
          </div>
        );
        return (
          <Glass x={1300} y={mix(590, 560, clamp01(menu))} w={560} h={258} r={38} opacity={o} scale={mix(0.84, 1, clamp01(menu))}>
            {item("收藏", picked > 0.5 ? "♥" : "♡", picked, 20)}
            {item("复制", "❐", 0, 134)}
          </Glass>
        );
      })()}
      {hold > 0 && fly < 1 && t > la + 1.6 ? (
        <div
          style={{
            position: "absolute",
            left: mix(1090, 1700, fly),
            top: mix(520, 300, fly) - Math.sin(fly * Math.PI) * 160,
            fontSize: mix(60, 96, fly),
            color: C.rose,
            opacity: 1 - prog(fly, 0.8, 1, E.lin),
            textShadow: "0 8px 30px rgba(208,106,144,0.45)",
            transform: `rotate(${fly * 24}deg)`,
          }}
        >
          ♥
        </div>
      ) : null}
      <Chip t={t} a={la + 2.2} b={out - 0.75} x={1700} y={330} text="已收进「收藏」" color={C.rose} />
    </>
  );
};

const mixColor = (on: number) => (on > 0.5 ? C.rose : C.mute);
