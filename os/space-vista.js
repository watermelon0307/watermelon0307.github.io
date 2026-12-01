/* WARMTH 3D SPACE · 窗外布景（畫在大型背景板上，貼在牆外；窗洞看出去就是一幅有層次的風景）。
   vista(T, parent, { panels:[{ pos, ry, w, h }], paint(g, w, h, night, t) }, quality) → { update(night), dispose() }
   日夜各一張貼圖、依 night 交叉淡入；MeshBasicMaterial、不受霧影響。 */
import { mk, rng } from './space-tex.js';
export function vista(T, W3D, parent, { panels, paintDay, paintNight, size = [1024, 512] }) {
  const day = mk(T, W3D, size[0], size[1], (g, w, h) => paintDay(g, w, h), { clamp: true }), night = mk(T, W3D, size[0], size[1], (g, w, h) => paintNight(g, w, h), { clamp: true });
  const group = new T.Group(); group.name = 'vista'; group.userData.noPick = true; parent.add(group);
  const items = [];
  for (const p of panels) {
    const geo = new T.PlaneGeometry(p.w, p.h);
    const a = new T.Mesh(geo, new T.MeshBasicMaterial({ map: day, fog: false, toneMapped: false })), b = new T.Mesh(geo, new T.MeshBasicMaterial({ map: night, fog: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    for (const m of [a, b]) { m.position.set(...p.pos); m.rotation.y = p.ry || 0; m.userData.noPick = true; m.userData.noReflect = true; group.add(m); }
    b.renderOrder = 1; items.push(b); b.userData.day = a;
  }
  return { group, update(n) { items.forEach((b) => { b.material.opacity = n; b.visible = n > 0.002; b.userData.day.visible = n < 0.998; /* 全夜時白天那張被蓋住，不用畫 */ }); }, dispose() { parent.remove(group); day.dispose(); night.dispose(); items.forEach((b) => { b.material.dispose(); }); } };
}
export { rng };
