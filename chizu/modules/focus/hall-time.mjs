// 共用時間表的算法：大家從同一個起點、同一個週期算，所以不用連線也會同步。純函式。
//   room = { start: 毫秒, focus: 25, rest: 5, long?, every? }　phaseAt(room, t) → { kind:'focus'|'rest', minutes, passed 這一段已過的毫秒, round 今天第幾段 }
export function phaseAt(room, t = Date.now()) {
  const F = room.focus * 60000, S = room.rest * 60000, L = (room.long || room.rest) * 60000, n = room.long ? Math.max(1, room.every || 4) : 1, lap = n * F + (n - 1) * S + L; let d = (((t - room.start) % lap) + lap) % lap; const laps = Math.floor((t - room.start) / lap);
  for (let i = 0; i < n; i++) { const r = i === n - 1 ? L : S; if (d < F) return { kind: 'focus', minutes: room.focus, passed: d, round: laps * n + i + 1 }; d -= F; if (d < r) return { kind: 'rest', minutes: r / 60000, passed: d, round: laps * n + i + 1 }; d -= r; }
  return { kind: 'focus', minutes: room.focus, passed: 0, round: 1 };
}
