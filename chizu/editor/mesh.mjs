// 3D 模型檔 → 三角形。看得懂 STL（文字與二進位）、OBJ、GLB／glTF 內嵌版。純函式。
//   readMesh(bytes, 檔名) → { pos:Float32Array, nor:Float32Array, col:Float32Array|null, count, min, max }
export function readMesh(bytes, name = '') {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), ext = name.split('.').pop().toLowerCase(), head = new TextDecoder().decode(u8.subarray(0, 400));
  let tri = null, col = null;
  if (u8.length > 12 && dv.getUint32(0, true) === 0x46546c67) ({ tri, col } = glb(u8, dv));
  else if (ext === 'gltf' || /^\s*\{/.test(head)) ({ tri, col } = gltf(JSON.parse(new TextDecoder().decode(u8)), null));
  else if (ext === 'obj' || /^\s*(?:#|v |o |g |mtllib)/m.test(head) && !/^\s*solid/.test(head)) tri = obj(new TextDecoder().decode(u8));
  else tri = stl(u8, dv, head);
  if (!tri?.length) throw new Error('這個檔案裡沒有看得懂的模型，試試 STL、OBJ 或 GLB。');
  const pos = Float32Array.from(tri), nor = new Float32Array(pos.length), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < min[k]) min[k] = pos[i]; if (pos[i] > max[k]) max[k] = pos[i]; }
  for (let i = 0; i + 8 < pos.length; i += 9) { const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; for (let k = 0; k < 9; k += 3) { nor[i + k] = x; nor[i + k + 1] = y; nor[i + k + 2] = z; } }
  return { pos, nor, col: col && col.length === pos.length ? Float32Array.from(col) : null, count: pos.length / 3, min, max };
}
function stl(u8, dv, head) {
  const n = u8.length > 84 ? dv.getUint32(80, true) : 0, out = [];
  if (n && 84 + n * 50 === u8.length) { for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) out.push(dv.getFloat32(84 + i * 50 + 12 + k * 4, true)); return out; }
  if (!/^\s*solid/.test(head)) return null; const re = /vertex\s+([-+.\deE]+)\s+([-+.\deE]+)\s+([-+.\deE]+)/g, t = new TextDecoder().decode(u8); let m; while ((m = re.exec(t))) out.push(+m[1], +m[2], +m[3]); return out.slice(0, out.length - (out.length % 9));
}
function obj(text) {
  const v = [], out = []; for (const line of text.split('\n')) { const p = line.trim().split(/\s+/); if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]); else if (p[0] === 'f') { const f = p.slice(1).map((x) => { const i = parseInt(x, 10); return v[i < 0 ? v.length + i : i - 1]; }); for (let i = 1; i + 1 < f.length; i++) if (f[0] && f[i] && f[i + 1]) out.push(...f[0], ...f[i], ...f[i + 1]); } } return out;
}
function glb(u8, dv) { let at = 12, json = null, bin = null; while (at + 8 <= u8.length) { const len = dv.getUint32(at, true), type = dv.getUint32(at + 4, true), part = u8.subarray(at + 8, at + 8 + len); if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(part)); else if (type === 0x004e4942) bin = part; at += 8 + len; } return gltf(json, bin); }
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, READ = { 5120: ['getInt8', 1], 5121: ['getUint8', 1], 5122: ['getInt16', 2], 5123: ['getUint16', 2], 5125: ['getUint32', 4], 5126: ['getFloat32', 4] };
function gltf(g, bin) {
  const bufs = (g.buffers || []).map((b, i) => (b.uri?.startsWith('data:') ? Uint8Array.from(atob(b.uri.split(',')[1]), (c) => c.charCodeAt(0)) : i === 0 ? bin : null)), tri = [], col = [];
  const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], b = bufs[v.buffer]; if (!b) throw new Error('這個 glTF 的資料放在另外的檔案，請改用單一檔案的 GLB。'); const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), [fn, sz] = READ[a.componentType], n = SIZE[a.type], step = v.byteStride || sz * n, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = []; for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out.push(dv[fn](base + k * step + c * sz, true)); return out; };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const local = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1]; };
  const visit = (i, m) => { const n = g.nodes[i], w = mul(m, local(n)); if (n.mesh != null) for (const p of g.meshes[n.mesh].primitives) { if ((p.mode ?? 4) !== 4 || p.attributes.POSITION == null) continue; const v = read(p.attributes.POSITION), ix = p.indices != null ? read(p.indices) : Array.from({ length: v.length / 3 }, (_, k) => k), c = g.materials?.[p.material]?.pbrMetallicRoughness?.baseColorFactor || [0.8, 0.78, 0.74, 1]; for (const k of ix) { const x = v[k * 3], y = v[k * 3 + 1], z = v[k * 3 + 2]; tri.push(w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]); col.push(c[0], c[1], c[2]); } } for (const k of n.children || []) visit(k, w); };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], roots = g.scenes?.[g.scene || 0]?.nodes || (g.nodes || []).map((_, i) => i); roots.forEach((i) => visit(i, I)); return { tri, col };
}
