// OBJ、STL 的讀法（純函式）→ { positions, normals, colors? }，三個頂點一組，直接放進 BufferGeometry。
export function parseObj(text) {
  const v = [], vn = [], vc = [], positions = [], normals = [], colors = []; let named = 0;
  for (const line of String(text).replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') { v.push([+p[1], +p[2], +p[3]]); if (p.length >= 7) { vc[v.length - 1] = [+p[4], +p[5], +p[6]]; named++; } } else if (p[0] === 'vn') vn.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'f') {
      const at = p.slice(1).map((s) => { const [a, , c] = s.split('/'), pick = (n, l) => (n > 0 ? n - 1 : l.length + +n); return [pick(+a, v), c ? pick(+c, vn) : -1]; });
      for (let i = 2; i < at.length; i++) {                                     // 多邊形拆成三角形
        const tri = [at[0], at[i - 1], at[i]], P = tri.map(([a]) => v[a]); if (P.some((x) => !x || x.some(Number.isNaN))) continue;
        const flat = normalOf(...P); tri.forEach(([a, n], j) => { positions.push(...P[j]); normals.push(...(vn[n] || flat)); if (named) colors.push(...(vc[a] || [0.8, 0.8, 0.8])); });
      }
    }
  }
  if (!positions.length) throw new Error('這個 OBJ 檔裡沒有可以畫的面');
  return { positions, normals, colors: named ? colors : null };
}
const normalOf = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
export function parseStl(buffer) {
  const view = new DataView(buffer), n = buffer.byteLength > 84 ? view.getUint32(80, true) : 0, positions = [], normals = [];
  if (n && buffer.byteLength >= 84 + n * 50) {
    for (let i = 0, o = 84; i < n; i++, o += 50) { const P = [1, 2, 3].map((k) => [0, 4, 8].map((d) => view.getFloat32(o + k * 12 + d, true))), f = normalOf(...P); P.forEach((p) => { positions.push(...p); normals.push(...f); }); }
  } else {
    const t = new TextDecoder().decode(buffer), all = [...t.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    for (let i = 0; i + 2 < all.length; i += 3) { const P = all.slice(i, i + 3), f = normalOf(...P); P.forEach((p) => { positions.push(...p); normals.push(...f); }); }
  }
  if (!positions.length) throw new Error('這個 STL 檔讀不出形狀');
  return { positions, normals, colors: null };
}
