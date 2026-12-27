// All non-interactive Home tiles in one document share one WebGL renderer.
// The clock lives on the page. No per-tile animation loop or weather requests here.
let renderer;
const tiles = new Map();
const fail = () => self.postMessage({type:'fallback'});

function prepare(id, options) {
  let tile = tiles.get(id);
  if (!tile) {
    const canvas = new OffscreenCanvas(8, 8);
    const ctx = canvas.getContext('2d');
    if (!ctx || !canvas.transferToImageBitmap) throw new Error('canvas');
    const scene = renderer.create({...options, tier:'eco'});
    if (!scene) throw new Error('scene');
    tile = {canvas, ctx, scene, options};
    tiles.set(id, tile);
  } else {
    const old = tile.options;
    if (old.skin !== options.skin) tile.scene.setSkin(options.skin);
    if (old.biome !== options.biome || old.residents.join() !== options.residents.join()) {
      tile.scene.setWorld(options.biome, options.residents);
    }
    if (old.dark !== options.dark) tile.scene.setDark(options.dark);
    tile.options = options;
  }
  return tile;
}

self.addEventListener('messageerror', fail);
self.onmessage = ({data}) => {
  const {id, type, seq, width, height, options, look, state} = data;
  if (type === 'drop') {
    tiles.get(id)?.scene.dispose();
    tiles.delete(id);
    return;
  }
  if (type !== 'frame') return;
  let bitmap;
  try {
    const started = performance.now();
    const {canvas, ctx, scene} = prepare(id, options);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    scene.size(width, height);
    if (!scene.frame(ctx, look, state)) return fail();
    bitmap = canvas.transferToImageBitmap();
    self.postMessage({type:'paint', id, seq, bitmap, ms:performance.now()-started}, [bitmap]);
  } catch {
    bitmap?.close();
    fail();
  }
};

async function start() {
  // Some WebKit builds expose the API but cannot create worker WebGL.
  // Check before downloading Three, and give this same context to the engine.
  const canvas = new OffscreenCanvas(2,2);
  if (!canvas.transferToImageBitmap ||
      !canvas.getContext('webgl2',{alpha:true, antialias:true, premultipliedAlpha:true, stencil:false})) return fail();
  const [{initialize}, THREE, shaders, parts] = await Promise.all([
    Promise.all([import('./wb-core.js'),import('./wb-shapes.js')]).then(()=>import('./wb-3d.js')),
    import('../../vendor/three/three.min.js'),import('./wb-3d-glsl.js'),import('./wb-3d-parts.js')
  ]);
  renderer = initialize(THREE, shaders, parts, canvas);
  renderer.onLost(fail);
  if (renderer.ok) self.postMessage({type:'ready', soft:renderer.soft, dpr:renderer.TIERS.eco.dpr});
  else fail();
}
start().catch(fail);
