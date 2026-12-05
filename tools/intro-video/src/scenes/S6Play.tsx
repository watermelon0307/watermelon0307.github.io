import React from "react";
import { seq, still } from "../kit/cap";
import { Clip, Phone, Shot } from "../kit/Phone";
import { Chars } from "../kit/Type";
import { E, beat, clamp01, mix, prog } from "../kit/time";
import { T } from "../schedule";
import { C, F, W } from "../theme";

type Item = { names: string[]; clip?: string; label: string; group: string; color: string; opt?: boolean };

/** 蒙太奇清單：每兩拍換一個功能。names 依序找第一張存在的截圖；opt 的在超過 16 個時先讓位。 */
export const PLAY_ITEMS: Item[] = [
  { names: ["werewolf"], label: "狼人杀", group: "一起玩", color: C.rose },
  { names: ["tycoon"], label: "大富翁", group: "一起玩", color: C.rose },
  { names: ["gacha"], label: "扭蛋机", group: "一起玩", color: C.rose },
  { names: ["boardclub"], label: "桌游俱乐部", group: "一起玩", color: C.rose, opt: true },
  { names: ["debate"], label: "辩论社", group: "一起玩", color: C.rose },
  { names: ["wander"], clip: "wander-fly", label: "平行漫游", group: "去远方", color: C.teal },
  { names: ["space"], label: "3D 房间", group: "去远方", color: C.teal },
  { names: ["clock"], clip: "clock3d", label: "立体时钟", group: "去远方", color: C.teal },
  { names: ["closet"], label: "衣柜", group: "过日子", color: C.gold },
  { names: ["camera"], label: "相机", group: "过日子", color: C.gold },
  { names: ["gallery", "anima"], label: "心象美术馆", group: "过日子", color: C.gold },
  { names: ["read"], label: "一起看书", group: "过日子", color: C.gold },
  { names: ["eats"], label: "外卖", group: "过日子", color: C.gold, opt: true },
  { names: ["themes", "theme"], label: "梦境主题", group: "随心换", color: C.violet },
  { names: ["icons", "icon-studio"], label: "图标工坊", group: "随心换", color: C.violet },
  { names: ["mcp"], label: "MCP 控制中心", group: "连世界", color: C.blue },
  { names: ["store", "member"], label: "会员与虹币", group: "连世界", color: C.blue },
  { names: ["creator", "market"], label: "创作者收益", group: "连世界", color: C.blue },
];

const has = (it: Item) => (it.clip && seq(it.clip)) || it.names.some((n) => still(n));
const nameOf = (it: Item) => it.names.find((n) => still(n)) ?? it.names[0];

/** 第 6 幕：功能蒙太奇。一排手機像轉盤一樣跟著拍點推進。 */
export const S6Play: React.FC<{ t: number }> = ({ t }) => {
  let items = PLAY_ITEMS.filter(has);
  // 超過 16 個就先拿掉次要的，維持「每兩拍一個」的節奏
  for (let k = items.length - 1; k >= 0 && items.length > 16; k--) if (items[k].opt) items.splice(k, 1);
  items = items.slice(0, 16);
  const list = items.length >= 4 ? items : PLAY_ITEMS;
  const n = list.length;
  const firstBeat = 48 * 4; // 第 48 小節第一拍
  const total = 56 * 4 - firstBeat; // 這一幕共 32 拍
  const per = total / n; // 每個功能佔幾拍
  // 連續的「目前第幾個」：在每個落點前快速滑過去，然後停住
  const idx = (() => {
    let v = 0;
    for (let k = 1; k < n; k++) {
      const land = beat(firstBeat + Math.round(k * per));
      v += prog(t, land - 0.34, land + 0.1, E.swift);
    }
    return v;
  })();
  const enter = prog(t, T.play - 0.7, T.play + 0.5, E.out);
  const leave = prog(t, T.finale - 0.75, T.finale - 0.05, E.in);
  const cur = Math.min(n - 1, Math.round(idx));
  const SP = 500;
  const cx = W / 2 + 250;

  const groupAt = (k: number) => list[Math.min(n - 1, k)].group;
  const gNow = groupAt(cur);
  let gStart = T.play;
  for (let k = 1; k <= cur; k++) {
    if (groupAt(k) !== groupAt(k - 1)) gStart = beat(firstBeat + Math.round(k * per)) - 0.2;
  }
  const curStart = cur === 0 ? T.play : beat(firstBeat + Math.round(cur * per)) - 0.2;

  return (
    <>
      {/* 背後的大字分類 */}
      <div
        style={{
          position: "absolute",
          left: 110,
          top: 150,
          fontFamily: F.serif,
          fontWeight: 900,
          fontSize: 250,
          letterSpacing: "0.04em",
          lineHeight: 1,
          color: "transparent",
          WebkitTextStroke: `2px ${list[cur].color}55`,
          opacity: clamp01(enter) * (1 - leave),
          whiteSpace: "nowrap",
        }}
      >
        <Chars key={gNow} text={gNow} t={t} a={gStart} stagger={0.05} dur={0.6} rise={0.3} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 120,
          top: 470,
          fontFamily: F.mono,
          fontSize: 28,
          letterSpacing: "0.3em",
          color: list[cur].color,
          opacity: 0.9 * clamp01(enter) * (1 - leave),
        }}
      >
        {String(cur + 1).padStart(2, "0")} / {String(n).padStart(2, "0")} — AND MORE
      </div>
      <div
        style={{
          position: "absolute",
          left: 114,
          top: 530,
          fontFamily: F.serif,
          fontWeight: 600,
          fontSize: 104,
          letterSpacing: "0.06em",
          color: C.ink,
          opacity: clamp01(enter) * (1 - leave),
          whiteSpace: "nowrap",
          textShadow: "0 8px 40px rgba(4,8,18,0.6)",
        }}
      >
        <Chars key={cur} text={list[cur].label} t={t} a={curStart} stagger={0.03} dur={0.42} rise={0.4} />
      </div>
      {/* 進度點 */}
      <div style={{ position: "absolute", left: 120, top: 706, display: "flex", gap: 12, opacity: clamp01(enter) * (1 - leave) }}>
        {list.map((it, k) => (
          <div
            key={k}
            style={{
              width: k === cur ? 46 : 12,
              height: 12,
              borderRadius: 99,
              background: k <= cur ? it.color : "rgba(154,170,195,0.3)",
            }}
          />
        ))}
      </div>

      {/* 手機轉盤 */}
      {list.map((it, k) => {
        const d = k - idx;
        if (d < -2.6 || d > 3.2) return null;
        const ad = Math.abs(d);
        const x = cx + d * SP * (1 - 0.06 * ad) + (1 - enter) * 900 - leave * 300 * d;
        const sc = mix(1, 0.7, clamp01(ad)) * mix(1, 0.86, clamp01(ad - 1));
        const o = clamp01(1.25 - ad * 0.42) * clamp01(enter * 2 - k * 0.12) * (1 - leave);
        return (
          <Phone
            key={k}
            x={x}
            y={552 + ad * 26 + Math.sin(t * 1.1 + k) * 4}
            w={400}
            scale={sc}
            ry={-d * 30}
            rx={4}
            rz={d * 1.5}
            opacity={d < 0 ? o * clamp01(1 + d * 1.5) : o}
            lit={mix(1, 0.5, clamp01(ad))}
            tint={it.color}
            shadow={mix(1, 0.4, clamp01(ad))}
          >
            {it.clip && seq(it.clip) ? <Clip name={it.clip} at={Math.max(0, t - T.play + 1)} loop /> : <Shot name={nameOf(it)} />}
          </Phone>
        );
      })}
    </>
  );
};
