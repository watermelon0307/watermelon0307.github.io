// 兩種畫面共用色票和動作時間。這裡不載入 WebGL。
// ───────── 主題 ─────────
export const THEME = {
  sweet: { zh: '甜品王國', bg: ['#FFE3EE', '#D9F2E8'], ground: '#CDEEDF', dots: '#FFFFFF', fog: '#F1FAF5', sky: '#FFF4FA', gnd: '#FFDCC4', key: '#FFF6EC', fill: '#FFC9DE', amb: 'sprinkle',
    pal: ['#FFB3C7', '#FFF1D6', '#BDEBD6', '#D9C8F5', '#FFD59E', '#FFC8B4'], acc: ['#8E5B4A', '#FF7FA3', '#FFFFFF', '#E8A15A'] },
  star: { zh: '星空夢境', bg: ['#2E3180', '#9C8AE0'], ground: '#46429A', dots: '#FFF6C8', fog: '#8A7FD8', sky: '#C9C2FF', gnd: '#4A3F8F', key: '#E8E6FF', fill: '#FFB8E8', amb: 'twinkle',
    pal: ['#F4F1FF', '#FFF2B3', '#C3B5FF', '#FFC2A8', '#B8E6FF', '#FFD6F0'], acc: ['#FFD86B', '#7C6BE0', '#FFFFFF', '#FF9EC7'] },
  neon: { zh: '霓虹都市', bg: ['#24184D', '#E58CB4'], ground: '#2C2350', dots: '#FF7FC0', fog: '#6E427E', sky: '#FFC2E0', gnd: '#3A2A60', key: '#FFE9F4', fill: '#7FE8FF', amb: 'glow',
    pal: ['#6A5F92', '#59507F', '#7A6BA8', '#5C5A86', '#706394', '#4F4877'], acc: ['#FF5FA2', '#4FE3FF', '#FFE45E', '#B07CFF'] },
  sakura: { zh: '櫻花庭院', bg: ['#FFE3EE', '#E2F2D6'], ground: '#CFE7BF', dots: '#FFFFFF', fog: '#F5F6EC', sky: '#FFF2F6', gnd: '#CFE6BE', key: '#FFF8EE', fill: '#FFD1E0', amb: 'petal',
    pal: ['#D9A777', '#CFCAC2', '#A8C98A', '#FFC3D6', '#E6C9A8', '#BFB8AE'], acc: ['#E8644E', '#FF9EBB', '#6E8F5A', '#FFFFFF'] },
  cat: { zh: '黑貓幻境', bg: ['#2A1E46', '#7A5AA0'], ground: '#30264A', dots: '#B794FF', fog: '#5A4683', sky: '#C7B2FF', gnd: '#30254A', key: '#F2E8FF', fill: '#8CFFC8', amb: 'firefly',
    pal: ['#4A3F66', '#8C5BA6', '#3F8C8C', '#D9A441', '#5B4C7A', '#A36C9E'], acc: ['#7CF29C', '#FFD166', '#2B2638', '#FFFFFF'] },
  sea: { zh: '海底世界', bg: ['#8FDDEB', '#2D78B0'], ground: '#F1D9AE', dots: '#FFFFFF', fog: '#A6DDEB', sky: '#D6F7FF', gnd: '#F7D9A8', key: '#F4FDFF', fill: '#8FE6FF', amb: 'bubble',
    pal: ['#FFB8E1', '#FFE9D6', '#8EF0E6', '#FF9C8A', '#F7F3FF', '#B9E4FF'], acc: ['#FF7FA8', '#5FD3C8', '#FFFFFF', '#FFC36B'] }
};

/** 把一個跳躍結果拆成照時間播放的片段 */
export function plan(res) {
  const segs = [];
  let r = res;
  for (let guard = 0; r && guard < 8; guard++) {
    segs.push({ k: 'air', a: r.t0, b: r.t1, r });
    if (r.kind === 'land') {
      if (r.slide) segs.push({ k: 'slide', a: r.t1, b: r.t1 + 0.32, r });
      if (r.chain) { segs.push({ k: 'spring', a: r.t1, b: r.chain.t0, r }); r = r.chain; continue; }
    } else if (r.kind === 'edge' || r.kind === 'slip') {
      const ta = r.slide ? r.t1 + 0.3 : r.t1;
      if (r.slide) segs.push({ k: 'slide', a: r.t1, b: ta, r });
      segs.push({ k: 'tip', a: ta, b: ta + 0.3, r });
      segs.push({ k: 'drop', a: ta + 0.3, b: ta + 0.66, r });
    }
    break;
  }
  return { segs, last: r, end: segs[segs.length - 1].b };
}

export function edgeOut(r, k) { const pt = r.kind === 'slip' && r.slide ? r.slide : r.edge || r.to; return { x: pt.x + r.dir.x * 0.4 * k * (r.short ? -1 : 1), z: pt.z + r.dir.z * 0.4 * k * (r.short ? -1 : 1) }; }
