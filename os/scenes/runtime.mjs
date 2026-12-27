// Shared by the city, home and coin renderers. Observe only mounted surfaces.
// A deferred GLTF can leave two attachments on the same canvas for one turn.
let observer, suspended = false;
const surfaces = new Map();
function notify(record) {
  const visible = record.intersects && !document.hidden && !suspended;
  for (const watch of record.watchers) {
    if (watch.visible === visible) continue;
    watch.visible = visible;
    watch.update(visible);
  }
}
function refresh(event) {
  if (event.type === 'pagehide') suspended = true;
  if (event.type === 'pageshow') suspended = false;
  for (const record of surfaces.values()) notify(record);
}
function start() {
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',refresh);
  window.addEventListener('pageshow',refresh);
  if (typeof IntersectionObserver !== 'undefined') {
    const active = new IntersectionObserver(entries=>{
      if (observer !== active) return;
      for (const entry of entries) {
        const record = surfaces.get(entry.target);
        if (!record) continue;
        record.intersects = entry.isIntersecting;
        notify(record);
      }
    });
    observer = active;
  }
}
function stop() {
  document.removeEventListener('visibilitychange',refresh);
  window.removeEventListener('pagehide',refresh);
  window.removeEventListener('pageshow',refresh);
  observer?.disconnect();
  observer = null;
  suspended = false;
}
export function observeSurface(node, update) {
  if (!surfaces.size) start();
  let record = surfaces.get(node);
  if (!record) {
    record = {intersects: !observer, watchers: new Set()};
    surfaces.set(node,record);
    observer?.observe(node);
  }
  const watch = {visible:false, update};
  record.watchers.add(watch);
  const release = () => {
    if (!record.watchers.delete(watch)) return;
    if (!record.watchers.size) {
      surfaces.delete(node);
      observer?.unobserve(node);
      if (!surfaces.size) stop();
    }
    if (watch.visible) update(false);
  };
  try { notify(record); }
  catch (error) { release(); throw error; }
  return release;
}

export function renderWhileVisible(renderer,timer,draw) {
  return observeSurface(renderer.domElement,visible=>{
    // A scene may return after minutes offscreen. Don't simulate that gap.
    if (visible) timer.reset();
    renderer.setAnimationLoop(visible ? draw : null);
  });
}
