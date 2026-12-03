/* WARMTH 3D SPACE · 動態天氣：晴、雨、雪、雷雨、霧。粒子全在 GPU 裡動（一個 draw call 一種），數量依畫質。
   weather.state（逐幀緩動到目標值）：{ rain, snow, fog, dark, flash } 都是 0…1；房間讀它來調燈光、霧與背景。 */
const TARGET = {
  clear: { rain: 0, snow: 0, fog: 0, dark: 0, wind: 0.2 },
  rain: { rain: 0.8, snow: 0, fog: 0.25, dark: 0.35, wind: 0.5 },
  snow: { rain: 0, snow: 1, fog: 0.3, dark: 0.12, wind: 0.35 },
  storm: { rain: 1, snow: 0, fog: 0.3, dark: 0.62, wind: 1.1 },
  fog: { rain: 0, snow: 0, fog: 1, dark: 0.2, wind: 0.1 }
};
export const WEATHER = [['clear', '晴朗'], ['rain', '小雨'], ['snow', '飄雪'], ['storm', '雷雨'], ['fog', '起霧']];

/** 雨絲：方形貼圖裡一道略斜的細長光（尾巴淡、頭亮）。 */
function streakTexture(T) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, 64); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.35, 'rgba(255,255,255,.45)'); lg.addColorStop(1, 'rgba(255,255,255,1)');
  g.strokeStyle = lg; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(28, 2); g.lineTo(36, 61); g.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function dotTexture(T) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export function createWeather({ T, W3D, parent, box = [26, 16, 26], center = [0, 5, 0], tint = '#cfe9ff', snowTint = '#ffffff', onThunder, stage = null, under = false }) {
  const Q = W3D.Q, [bw, bh, bd] = box;
  const group = new T.Group(); group.position.set(center[0], center[1] - bh / 2, center[2]); group.userData.noPick = true; group.name = 'weather';
  const rnd = W3D.util.rng(77);
  const nRain = Math.round(900 * Math.max(0.4, Q.density)), nSnow = Math.round(700 * Math.max(0.4, Q.density));   // 雨絲改成點精靈（比線段大），數量少一點
  // 「洞」：目前這一層的室內（世界座標的盒子），雨雪不落進屋裡（剖面屋看得到室內）；兩個洞，min>max＝沒有
  const hole = (a, b) => ({ value: new T.Vector3(a, a, a), b: new T.Vector3(b, b, b) });
  const h0 = hole(1e5, -1e5), h1 = hole(1e5, -1e5);
  const uni = { uTime: { value: 0 }, uAmount: { value: 0 }, uH: { value: bh }, uWind: { value: 0.3 }, uColor: { value: new T.Color(tint) }, uAlpha: { value: 0.5 },
    uPx: { value: 1 }, uH0a: h0, uH0b: { value: h0.b }, uH1a: h1, uH1b: { value: h1.b } };
  const HOLE = `uniform vec3 uH0a, uH0b, uH1a, uH1b;
    float inHole(vec3 w){ vec3 a = step(uH0a, w) * step(w, uH0b); vec3 b = step(uH1a, w) * step(w, uH1b); return max(a.x*a.y*a.z, b.x*b.y*b.z); }`;

  // 雨：每一滴是一個點精靈，畫成一道細長的雨絲（大小依螢幕像素密度，手機的高解析螢幕上不會細到看不見）
  //     海底的房間（under）：雨變成細細往下沉的「海雪」
  const rg = new T.BufferGeometry(), rp = new Float32Array(nRain * 3), rs = new Float32Array(nRain);
  for (let i = 0; i < nRain; i++) { rp.set([(rnd() - 0.5) * bw, rnd() * bh, (rnd() - 0.5) * bd], i * 3); rs[i] = rnd(); }
  rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('aSeed', new T.BufferAttribute(rs, 1));
  const streak = under ? null : streakTexture(T), dot = dotTexture(T);
  const rainMat = new T.ShaderMaterial({
    uniforms: Object.assign({ uSpeed: { value: under ? 0.9 : 15 }, uMap: { value: under ? dot : streak }, uSize: { value: under ? 0.1 : 0.95 } }, uni, { uAmount: { value: 0 } }), transparent: true, depthWrite: false, fog: false,   // uAmount：雨、雪各自的量（原本共用同一個 uniform，雪的 0 蓋掉雨，雨從來沒出現過）
    vertexShader: `uniform float uTime,uH,uWind,uAmount,uSpeed,uSize,uPx; attribute float aSeed; varying float vA; ${HOLE}
      void main(){ float vis = step(aSeed, uAmount);
        float y = mod(position.y - uTime*uSpeed*(0.85+0.3*aSeed), uH);
        vec3 p = vec3(position.x + y*uWind*0.12, y, position.z);
        vec4 wp = modelMatrix*vec4(p,1.0); vis *= 1.0 - inHole(wp.xyz);
        vA = vis*(0.45+0.55*aSeed);
        vec4 mv = viewMatrix*wp; gl_Position = projectionMatrix*mv;
        gl_PointSize = uSize*(0.75+0.5*aSeed)*uPx/max(0.5,-mv.z); if(vis<0.5) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uAlpha; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor, t.a*vA*uAlpha); }`
  });
  const rain = new T.Points(rg, rainMat); rain.frustumCulled = false; rain.renderOrder = 8;

  // 雪：柔軟的圓點
  const sg = new T.BufferGeometry(), sp = new Float32Array(nSnow * 3), ss = new Float32Array(nSnow);
  for (let i = 0; i < nSnow; i++) { sp.set([(rnd() - 0.5) * bw, rnd() * bh, (rnd() - 0.5) * bd], i * 3); ss[i] = rnd(); }
  sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('aSeed', new T.BufferAttribute(ss, 1));
  const snowMat = new T.ShaderMaterial({
    uniforms: Object.assign({ uMap: { value: dot }, uSize: { value: under ? 0.18 : 0.2 }, uColor2: { value: new T.Color(snowTint) } }, uni, { uAmount: { value: 0 } }), transparent: true, depthWrite: false, fog: false,
    vertexShader: `uniform float uTime,uH,uWind,uAmount,uSize,uPx; attribute float aSeed; varying float vA; ${HOLE}
      void main(){ float vis = step(aSeed, uAmount);
        float y = mod(position.y - uTime*(1.1+1.2*aSeed), uH);
        vec3 p = vec3(position.x + sin(uTime*(0.4+aSeed)+position.y)*0.5 + uWind*y*0.05, y, position.z + cos(uTime*0.5+aSeed*9.0)*0.4);
        vec4 wp = modelMatrix*vec4(p,1.0); vis *= 1.0 - inHole(wp.xyz);
        vec4 mv = viewMatrix*wp; gl_Position = projectionMatrix*mv;
        gl_PointSize = uSize*(0.55+0.9*aSeed)*uPx/max(0.5,-mv.z); vA = vis*(0.55+0.45*aSeed); if(vis<0.5) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor2; uniform float uAlpha; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor2, t.a*vA*uAlpha*1.5); }`
  });
  const snow = new T.Points(sg, snowMat); snow.frustumCulled = false; snow.renderOrder = 8;
  group.add(rain, snow); parent.add(group);
  /** 點的大小換成螢幕像素：畫布高度的一半（實際像素，含像素密度）。 */
  const pxScale = () => { try { const r = stage && stage.renderer; if (!r) return 422; const v = new T.Vector2(); r.getDrawingBufferSize(v); return v.y / 2; } catch (e) { return 422; } };

  const st = { name: 'clear', rain: 0, snow: 0, fog: 0, dark: 0, flash: 0, wind: 0.2 };
  let tgt = TARGET.clear, nextBolt = 4, bolt = 0, boltT = 0;
  const api = {
    state: st, group,
    set(name) { if (!TARGET[name]) name = 'clear'; st.name = name; tgt = TARGET[name]; nextBolt = name === 'storm' ? 1.2 : 1e9; },
    setTint(c) { uni.uColor.value.set(c); },
    /** 雨雪不落進這些盒子（世界座標 [[minX,minY,minZ],[maxX,maxY,maxZ]]，最多兩個；不給＝沒有洞）。 */
    setHoles(list) { [h0, h1].forEach((h, i) => { const b = list && list[i]; if (b) { h.value.set(b[0][0], b[0][1], b[0][2]); h.b.set(b[1][0], b[1][1], b[1][2]); } else { h.value.setScalar(1e5); h.b.setScalar(-1e5); } }); },
    update(dt, t) {
      const k = 1 - Math.exp(-dt * 1.6);
      for (const n of ['rain', 'snow', 'fog', 'dark', 'wind']) st[n] += (tgt[n] - st[n]) * k;
      uni.uTime.value = t; rain.visible = st.rain > 0.01; snow.visible = st.snow > 0.01;
      if (rain.visible || snow.visible) uni.uPx.value = pxScale();
      uni.uAmount.value = 1; rainMat.uniforms.uAmount.value = st.rain; snowMat.uniforms.uAmount.value = st.snow;
      rainMat.uniforms.uWind.value = snowMat.uniforms.uWind.value = st.wind * 4;
      rainMat.uniforms.uAlpha.value = 0.9; snowMat.uniforms.uAlpha.value = 0.9;
      if (tgt === TARGET.storm) {
        nextBolt -= dt;
        if (nextBolt < 0) { nextBolt = 3 + Math.random() * 6; bolt = 1; boltT = 0; if (onThunder) setTimeout(() => onThunder(), 250 + Math.random() * 500); }
      }
      if (bolt > 0) { boltT += dt; const p = boltT / 0.5; st.flash = p < 0.12 ? p / 0.12 : p < 0.22 ? 0.25 : p < 0.3 ? 0.9 : Math.max(0, 1 - (p - 0.3) / 0.7); if (p >= 1) { bolt = 0; st.flash = 0; } }
      else st.flash = 0;
    },
    dispose() { parent.remove(group); rg.dispose(); sg.dispose(); rainMat.dispose(); snowMat.dispose(); dot.dispose(); if (streak) streak.dispose(); }
  };
  return api;
}
