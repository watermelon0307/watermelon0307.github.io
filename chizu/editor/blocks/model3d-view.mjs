// 3D 模型的畫面：載入、打光、轉、縮放。要畫的時候才畫一格，停著不耗電。
// GLB 用三方套件裡現成的讀取器（vendor/three-vrm），OBJ 與 STL 自己讀（vendor/three）。兩份 three 不能混用，所以整個畫面跟著檔案種類走。
import { parseObj, parseStl } from './mesh.mjs';

const ROOT = new URL('../../../vendor/', import.meta.url).href;
async function open(buffer, ext) {
  if (ext === 'glb' || ext === 'gltf') {
    const T = await import(ROOT + 'three-vrm/three-vrm.bundle.min.js');
    try { const g = await new T.GLTFLoader().parseAsync(ext === 'gltf' ? new TextDecoder().decode(buffer) : buffer, ''); return { T, root: g.scene }; } catch (e) { console.warn(e); throw new Error(ext === 'gltf' ? '分開存的 gltf 缺了旁邊的檔案，換成單一個 GLB 再放' : '這個 GLB 檔讀不出來，可能壞了或用了不支援的壓縮'); }
  }
  const T = await import(ROOT + 'three/three.min.js'), m = ext === 'stl' ? parseStl(buffer) : parseObj(new TextDecoder().decode(buffer)), g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(m.positions, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(m.normals, 3)); if (m.colors) g.setAttribute('color', new T.Float32BufferAttribute(m.colors, 3));
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: m.colors ? 0xffffff : 0xd9cdbd, roughness: 0.75, metalness: 0, vertexColors: !!m.colors, side: T.DoubleSide }));
  if (ext === 'stl') mesh.rotation.x = -Math.PI / 2;                             // STL 的慣例是 Z 朝上
  return { T, root: mesh };
}
/** 在 canvas 上放一個模型 → { resize(w,h), turn(dx,dy), zoom(倍率), reset(), wire(要不要只看線框), shot()→Blob, stop(), size:[寬, 高, 深], faces }；size 是檔案裡的單位 */
export async function show3d(canvas, buffer, ext) {
  const { T, root } = await open(buffer, ext);
  let renderer; try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false }); } catch { throw new Error('這個瀏覽器沒有開啟 3D 繪圖'); }
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, 0.01, 1000), pivot = new (T.Group || T.Scene)();           // 有一份 three 沒有匯出 Group；空的 Scene 一樣可以當容器
  const box = new T.Box3().setFromObject(root), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3()), big = Math.max(size.x, size.y, size.z) || 1;
  root.position.sub(mid); pivot.add(root); pivot.scale.setScalar(2 / big);                                      // 不管原本多大，都縮到一樣大來看
  scene.add(pivot, new T.HemisphereLight(0xffffff, 0xb9ac9b, 2.1)); const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(2.5, 4, 3); scene.add(sun);
  let yaw = 0.6, pitch = 0.25, far = 5.2, raf = 0, dead = false;
  const meshes = []; root.traverse?.((o) => { if (o.isMesh) meshes.push(o); }); const faces = Math.round(meshes.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position?.count ?? 0) / 3, 0));
  const draw = () => { raf = 0; if (dead) return; const c = Math.cos(pitch); cam.position.set(Math.sin(yaw) * c * far, Math.sin(pitch) * far, Math.cos(yaw) * c * far); cam.lookAt(0, 0, 0); renderer.render(scene, cam); }, ask = () => { raf ||= requestAnimationFrame(draw); };
  const api = {
    resize(w, h) { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 48 : 35; cam.updateProjectionMatrix(); ask(); },
    turn(dx, dy) { yaw -= dx * 0.009; pitch = Math.max(-1.45, Math.min(1.45, pitch + dy * 0.009)); ask(); }, zoom(k) { far = Math.max(1.6, Math.min(16, far * k)); ask(); }, reset() { yaw = 0.6; pitch = 0.25; far = 5.2; ask(); },
    size: [size.x, size.y, size.z], faces, wire(on) { for (const m of meshes) for (const x of [].concat(m.material || [])) x.wireframe = !!on; ask(); },
    shot: () => new Promise((ok) => { draw(); canvas.toBlob(ok, 'image/webp', 0.85); }),
    stop() { dead = true; cancelAnimationFrame(raf); root.traverse?.((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) v?.isTexture && v.dispose(); m.dispose(); } }); renderer.dispose(); renderer.forceContextLoss?.(); }
  };
  ask();
  return api;
}
