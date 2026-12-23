// 3D 模型當桌寵：讀使用者自己的 GLB／VRM。要用到才載入 /vendor/three-vrm/（three.js 與 VRM 讀取器，MIT），檔案只留在這台裝置。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
const LIB = new URL('../../../vendor/three-vrm/three-vrm.bundle.min.js', import.meta.url).href;
let lib = null; const three = () => (lib ||= import(LIB).catch(() => { lib = null; throw new Error('3D 的程式還沒下載到。連上網路後再試一次。'); }));

export async function openModel(blob) {
  const T = await three(), loader = new T.GLTFLoader(); loader.register((p) => new T.VRMLoaderPlugin(p)); let f;
  try { f = await loader.parseAsync(await blob.arrayBuffer(), ''); } catch (e) { console.warn(e); throw new Error(/draco|meshopt|ktx/i.test(e?.message || '') ? '這個模型用了壓縮格式，先轉成沒壓縮的 GLB 再放進來。' : '這個模型打不開。要選 .glb 或 .vrm 檔。'); }
  const vrm = f.userData.vrm || null, scene = vrm?.scene || f.scene; if (!scene) throw new Error('這個檔案裡沒有模型。'); if (vrm) T.VRMUtils.rotateVRM0(vrm);
  scene.traverse((o) => { o.frustumCulled = false; }); scene.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(scene), s = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3()), k = 1 / Math.max(s.y, s.x * 0.8, 0.0001), pivot = new T.Object3D();
  scene.position.sub(new T.Vector3(c.x, box.min.y, c.z)); pivot.add(scene); pivot.scale.setScalar(k);
  return { T, vrm, scene, pivot, clips: (f.animations || []).filter((a) => a.duration > 0), info: infoOf(vrm) };
}
// 作者寫在模型裡的授權資料
const infoOf = (vrm) => { const m = vrm?.meta; return m ? { name: m.name || m.title || '', author: [].concat(m.authors || m.author || []).join('、') } : { name: '', author: '' }; };

// GLB 自帶的動畫：自己照時間取樣（打包好的 three 沒有動畫播放器）
const LIKE = { walk: /walk|run|走|跑/i, rest: /sleep|rest|lie|sit|睡|坐/i, happy: /happy|dance|jump|joy|wave|跳|開心|揮/i, idle: /idle|stand|breath|wait|loop|待機|站/i }, KIND = { walk: 'walk', run: 'walk', rest: 'rest', happy: 'happy', done: 'happy', wave: 'happy' };
export const clipFor = (clips, state) => clips.find((c) => LIKE[KIND[state] || 'idle'].test(c.name)) || clips.find((c) => LIKE.idle.test(c.name)) || clips[0] || null;
function sampler(root, clip) {
  const list = clip.tracks.map((t) => { const i = t.name.lastIndexOf('.'), node = root.getObjectByName(t.name.slice(0, i)), to = node?.[t.name.slice(i + 1)]; return to && { at: t.createInterpolant(), to }; }).filter(Boolean);
  return (time) => { for (const { at, to } of list) { const v = at.evaluate(time % clip.duration); if (to.fromArray) to.fromArray(v); else for (let n = 0; n < v.length; n++) to[n] = v[n]; } };
}
// VRM 沒有動畫：照姿勢擺骨頭。s＝舊版 VRM 的軸是反的
function poseVRM(v, state, t, s) {
  const turn = (n, x = 0, y = 0, z = 0) => v.humanoid?.getNormalizedBoneNode(n)?.rotation.set(x * s, y, z * s), w = Math.sin(t * 2), step = Math.sin(t * 7), p = { arm: [0, 1.24, 0, -1.24], fore: [0, 0], leg: [0, 0], knee: [0, 0], head: [w * 0.02, Math.sin(t * 0.7) * 0.08, 0], lift: 0, face: '', amount: 0, eyes: t % 4.6 < 0.14 ? 1 : 0 };
  if (state === 'walk' || state === 'run') Object.assign(p, { arm: [step * 0.4, 1.2, -step * 0.4, -1.2], leg: [-step * 0.5, step * 0.5], knee: [Math.max(0, step) * 0.8, Math.max(0, -step) * 0.8], lift: Math.abs(step) * 0.012 });
  else if (state === 'rest') Object.assign(p, { head: [0.42 + w * 0.015, 0, 0.08], eyes: 1, face: 'relaxed', amount: 0.4 });
  else if (state === 'happy' || state === 'done') Object.assign(p, { arm: [0, -0.9, 0, 0.9], lift: Math.abs(Math.sin(t * 5)) * 0.05, face: 'happy', amount: 0.9 });
  else if (state === 'wave') Object.assign(p, { arm: [0, 1.24, 0, 0.85], fore: [0, 0.5 + Math.sin(t * 8) * 0.35], face: 'happy', amount: 0.6 });
  else if (state === 'hang') Object.assign(p, { arm: [0, 0.75, 0, -0.75], leg: [step * 0.2, -step * 0.2], face: 'surprised', amount: 0.7 });
  else if (state === 'fail' || state === 'oops') Object.assign(p, { head: [0.3, 0, 0], face: 'sad', amount: 0.8 });
  else if (state === 'music') p.head = [0, 0, Math.sin(t * 5) * 0.13]; else if (['work', 'read', 'create', 'think'].includes(state)) p.head = [0.18 + w * 0.02, 0.12, state === 'think' ? 0.14 : 0];
  turn('leftUpperArm', p.arm[0], 0, -p.arm[1]); turn('rightUpperArm', p.arm[2], 0, -p.arm[3]); turn('leftLowerArm', 0, 0, p.fore[0]); turn('rightLowerArm', 0, 0, -p.fore[1]);
  turn('leftUpperLeg', p.leg[0]); turn('rightUpperLeg', p.leg[1]); turn('leftLowerLeg', p.knee[0]); turn('rightLowerLeg', p.knee[1]); turn('head', ...p.head); turn('spine', w * 0.012);
  const e = v.expressionManager; if (e) { for (const n of ['happy', 'sad', 'relaxed', 'surprised']) e.setValue(n, n === p.face ? p.amount : 0); e.setValue('blink', p.face === 'happy' && p.amount > 0.8 ? 0 : p.eyes); }
  return p.lift;
}

export function Model({ body, state = 'idle', size, flip, still }) {
  const ref = useRef(), at = useRef({}), [err, fail] = useState(''), [ready, setReady] = useState(false); at.current = { state, flip, still, turn: body.turn || 0, zoom: body.zoom || 1 };
  useEffect(() => {
    let live = true, raf = 0, gl = null, m = null, last = 0, time = 0, face = 0, clip = null, play = null; const vis = { on: true }, io = new IntersectionObserver((l) => { vis.on = l.at(-1).isIntersecting; }); io.observe(ref.current);
    (async () => {
      const blob = await blobs.blob(body.blob); if (!blob) throw new Error('找不到模型檔。可能換了裝置，請重新放進來。'); m = await openModel(blob); if (!live) return m.T.VRMUtils.deepDispose(m.scene); const { T } = m;
      try { gl = new T.WebGLRenderer({ canvas: ref.current, alpha: true, antialias: true, powerPreference: 'low-power' }); } catch { throw new Error('這台裝置的瀏覽器不能畫 3D。'); }
      gl.setPixelRatio(Math.min(2, devicePixelRatio || 1)); gl.setSize(size, size, false); gl.outputColorSpace = T.SRGBColorSpace;
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, 0.1, 30), sun = new T.DirectionalLight(0xffffff, 2.4); sun.position.set(1, 2.2, 2.6); scene.add(m.pivot, sun, new T.AmbientLight(0xffffff, 1.5)); cam.position.set(0, 0.62, 3.3); cam.lookAt(0, 0.52, 0);
      const base = m.pivot.scale.x, old = m.vrm?.meta?.metaVersion === '0' ? -1 : 1, draw = (dt) => {
        const a = at.current, c = m.vrm ? null : clipFor(m.clips, a.state), walking = a.state === 'walk'; time += dt; if (c && c !== clip) { clip = c; play = sampler(m.scene, c); }
        let lift = 0; if (m.vrm) { lift = poseVRM(m.vrm, a.state, time, old); m.vrm.update(dt); } else if (play) play(time); else lift = ['happy', 'done', 'wave'].includes(a.state) ? Math.abs(Math.sin(time * 5)) * 0.06 : walking ? Math.abs(Math.sin(time * 7)) * 0.03 : 0;
        const want = (walking ? (a.flip ? -1.15 : 1.15) : 0) + a.turn * Math.PI / 180, puff = m.vrm || play ? 0 : Math.sin(time * 2) * 0.012, k = base * a.zoom; face += (want - face) * (dt ? Math.min(1, dt * 7) : 1);
        m.pivot.rotation.y = face; m.pivot.position.y = lift + 0.02; m.pivot.scale.set(k * (1 - puff), k * (1 + puff), k * (1 - puff)); gl.render(scene, cam);
      };
      draw(0); setReady(true); const loop = (n) => { raf = requestAnimationFrame(loop); if (n - last < 32 || document.hidden || !vis.on) return; const dt = Math.min(0.1, (n - last) / 1000); last = n; const a = at.current, sig = a.state + a.flip + a.turn + a.zoom; if (a.still) { if (loop.sig !== sig) { loop.sig = sig; time = 1; draw(0); } } else draw(dt); }; raf = requestAnimationFrame(loop);
    })().catch((e) => live && fail(e.message || '這個模型打不開。'));
    return () => { live = false; io.disconnect(); cancelAnimationFrame(raf); if (m && gl) m.T.VRMUtils.deepDispose(m.scene); gl?.dispose(); };
  }, [body.blob, size]);
  return html`<span class=${'mp-solid' + (ready ? ' is-ready' : '')} style=${{ width: size + 'px', height: size + 'px' }}><canvas ref=${ref} style=${{ width: size + 'px', height: size + 'px' }} />${err && html`<small>${err}</small>`}</span>`;
}
