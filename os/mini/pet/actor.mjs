// 一隻動物：把身材、毛、臉、姿勢接起來，算出畫一格要用的全部東西。活的畫面和小照片都用這裡。
import { M, add, mul, dot, lerp, unit } from './math.mjs';
import { solve as walk4, PARTS as LIMBS } from './bones.mjs';
import { grow } from './hide.mjs';

const LOAD = { cat: () => import('./cat.mjs'), dog: () => import('./dog.mjs'), rabbit: () => import('./rabbit.mjs'), hamster: () => import('./hamster.mjs'), bird: () => import('./bird.mjs'), tortoise: () => import('./tortoise.mjs'), fish: () => import('./fish.mjs'), plant: () => import('./plant.mjs') };
const kept = new Map();
/** 準備好一隻：同一隻、同一個大小只長一次毛。hairs 少一點給小照片用 */
export async function actor(kind, coat, seed, g, hairs = 20000) {
  const key = [kind, coat, seed, g, hairs].join(':'); let a = kept.get(key); if (a) { kept.delete(key); kept.set(key, a); return a; }
  const K = await LOAD[kind](), id = K.COATS[coat] ? coat : Object.keys(K.COATS)[0], k = K.build(g, id, seed), poses = K.poses(k), names = K.PARTS || LIMBS;
  a = { kind, coat: id, seed, g, K, k, poses, names, solve: k.solve || walk4, model: grow(k, poses.stand, K.coat(id, seed, g), { hairs: kind === 'plant' ? 0 : hairs, seed, flow: K.FLOW || {}, parts: K.PARTS, masks: K.MASKS, spare: poses.fly, faces: K.FACES.map((f) => ({ part: names.indexOf(f === 'front' || K.PARTS ? 'skull' : 'muzzle') })) }) };
  kept.set(key, a); if (kept.size > 8) kept.delete(kept.keys().next().value); return a;
}
const inverse = (N, v) => [N[0] * v[0] + N[1] * v[1] + N[2] * v[2], N[4] * v[0] + N[5] * v[1] + N[6] * v[2], N[8] * v[0] + N[9] * v[1] + N[10] * v[2]];
/** 站在房間裡的位置和方向 → 矩陣 */
export const stand = (o = [0, 0, 0], yaw = 0, k = 1) => M.mul(M.mul(M.move(...o), M.rotY(yaw)), M.scale(k));
/**
 * 一格畫面。o：{ pose, at 房間裡的位置, yaw 面向（0＝往右、負的＝轉向我們）, eyes: {open, look, dark}, props 房間裡的東西, fate, touch, extra 給外掛零件的參數 }
 */
export function frame(a, cam, light, o) {
  const N = stand(o.at, o.yaw || 0), body = a.solve(a.k, o.pose), J = body.J, hd = a.k.head.k, right = 26, F = a.K.FACES;
  const tex = F.length ? a.K.drawFace(a.coat, { open: 1, dark: .5, snout: a.kind === 'dog' ? lerp(.72, 1, a.g) : 1, ...o.eyes }) : [], faces = tex.map((t, i) => (F[i] === 'front' ? { tex: t, o: J.at(34, t.at[1], 0), x: mul(J.s, -t.half * hd), y: mul(J.u, t.half * hd), z: J.f } : { tex: t, o: J.at(t.at[0], t.at[1], F[i] === 'right' ? right : -right), x: mul(J.f, t.half * hd), y: mul(J.u, t.half * hd), z: mul(J.s, F[i] === 'right' ? 1 : -1) }));
  const mine = a.K.extras ? a.K.extras(a.coat, a.k, body, a.seed, o.extra || {}).map((x) => ({ ...x, at: x.at ? M.mul(N, x.at) : N })) : [], spots = [...(o.spots || [])], k = light.key, sx = k[0] / k[1] * .5, sz = k[2] / k[1] * .5, floor = o.floor || 0;
  if (o.shade !== 0) for (let i = 0; i < body.A.length; i += 4) for (const X of [body.A, body.B]) { const r = X[i + 3]; if (r < .2) continue; const p = M.point(N, [X[i], X[i + 1], X[i + 2]]), y = Math.max(0, p[1] - floor); spots.push([p[0] - sx * y, p[2] - sz * y, r * 1.5 + y * .22, .22 * (o.shade ?? 1) * Math.exp(-y / 34)]); }
  return { N, body, J, draw: { V: M.mul(cam.V, N), view: inverse(N, cam.view), light: { ...light, key: inverse(N, light.key) }, body, faces, spots, props: [...mine, ...(o.props || [])], touch: o.touch, fate: o.fate, room: { V: cam.V, view: cam.view, key: light.key } } };
}
/** 房間的一條線換成牠身上的座標：手指摸到哪裡 */
export const into = (N, ray) => ({ from: inverse(N, [ray.from[0] - N[12], ray.from[1] - N[13], ray.from[2] - N[14]]), dir: inverse(N, ray.dir), far: ray.far });
/** 身上某一截的表面，朝著鏡頭的那一側：對方摸在哪裡 */
export function skinAt(body, part, t, view) { const { A, B } = body, i = part * 4, p = [lerp(A[i], B[i], t), lerp(A[i + 1], B[i + 1], t), lerp(A[i + 2], B[i + 2], t)], ax = unit([B[i] - A[i], B[i + 1] - A[i + 1], B[i + 2] - A[i + 2]]), v = unit(add(view, ax, -dot(view, ax))); return add(p, v, lerp(A[i + 3], B[i + 3], t)); }
