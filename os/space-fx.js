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

function dotTexture(T) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export function createWeather({ T, W3D, parent, box = [26, 16, 26], center = [0, 5, 0], tint = '#cfe9ff', snowTint = '#ffffff', onThunder }) {
  const Q = W3D.Q, [bw, bh, bd] = box;
  const group = new T.Group(); group.position.set(center[0], center[1] - bh / 2, center[2]); group.userData.noPick = true; group.name = 'weather';
  const rnd = W3D.util.rng(77);
  const nRain = Math.round(1400 * Math.max(0.4, Q.density)), nSnow = Math.round(700 * Math.max(0.4, Q.density));
  const uni = { uTime: { value: 0 }, uAmount: { value: 0 }, uH: { value: bh }, uWind: { value: 0.3 }, uColor: { value: new T.Color(tint) }, uAlpha: { value: 0.5 } };

  // 雨：每一道是一條短線段
  const rg = new T.BufferGeometry(), rp = new Float32Array(nRain * 6), re = new Float32Array(nRain * 2), rs = new Float32Array(nRain * 2);
  for (let i = 0; i < nRain; i++) {
    const x = (rnd() - 0.5) * bw, y = rnd() * bh, z = (rnd() - 0.5) * bd, s = rnd();
    for (let k = 0; k < 2; k++) { rp.set([x, y, z], i * 6 + k * 3); re[i * 2 + k] = k; rs[i * 2 + k] = s; }
  }
  rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('aEnd', new T.BufferAttribute(re, 1)); rg.setAttribute('aSeed', new T.BufferAttribute(rs, 1));
  const rainMat = new T.ShaderMaterial({
    uniforms: Object.assign({ uSpeed: { value: 22 } }, uni), transparent: true, depthWrite: false, fog: false,
    vertexShader: `uniform float uTime,uH,uWind,uAmount,uSpeed; attribute float aEnd; attribute float aSeed; varying float vA;
      void main(){ float vis = step(aSeed, uAmount);
        float y = mod(position.y - uTime*uSpeed*(0.85+0.3*aSeed), uH);
        vec3 p = vec3(position.x + (y*uWind*0.12), y + aEnd*1.5, position.z);
        vA = vis*(1.0-aEnd*0.9)*(0.4+0.6*aSeed);
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; if(vis<0.5) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA; void main(){ gl_FragColor = vec4(uColor, vA*uAlpha); }`
  });
  const rain = new T.LineSegments(rg, rainMat); rain.frustumCulled = false; rain.renderOrder = 8;

  // 雪：圓點
  const sg = new T.BufferGeometry(), sp = new Float32Array(nSnow * 3), ss = new Float32Array(nSnow);
  for (let i = 0; i < nSnow; i++) { sp.set([(rnd() - 0.5) * bw, rnd() * bh, (rnd() - 0.5) * bd], i * 3); ss[i] = rnd(); }
  sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('aSeed', new T.BufferAttribute(ss, 1));
  const dot = dotTexture(T);
  const snowMat = new T.ShaderMaterial({
    uniforms: Object.assign({ uMap: { value: dot }, uScale: { value: 360 }, uColor2: { value: new T.Color(snowTint) } }, uni), transparent: true, depthWrite: false, fog: false,
    vertexShader: `uniform float uTime,uH,uWind,uAmount,uScale; attribute float aSeed; varying float vA;
      void main(){ float vis = step(aSeed, uAmount);
        float y = mod(position.y - uTime*(1.1+1.2*aSeed), uH);
        vec3 p = vec3(position.x + sin(uTime*(0.4+aSeed)+position.y)*0.5 + uWind*y*0.05, y, position.z + cos(uTime*0.5+aSeed*9.0)*0.4);
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = (0.05+0.07*aSeed)*uScale/(-mv.z); vA = vis*(0.5+0.5*aSeed); if(vis<0.5) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor2; uniform float uAlpha; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor2, t.a*vA*uAlpha*1.5); }`
  });
  const snow = new T.Points(sg, snowMat); snow.frustumCulled = false; snow.renderOrder = 8;
  group.add(rain, snow); parent.add(group);

  const st = { name: 'clear', rain: 0, snow: 0, fog: 0, dark: 0, flash: 0, wind: 0.2 };
  let tgt = TARGET.clear, nextBolt = 4, bolt = 0, boltT = 0;
  const api = {
    state: st, group,
    set(name) { if (!TARGET[name]) name = 'clear'; st.name = name; tgt = TARGET[name]; nextBolt = name === 'storm' ? 1.2 : 1e9; },
    setTint(c) { uni.uColor.value.set(c); },
    update(dt, t) {
      const k = 1 - Math.exp(-dt * 1.6);
      for (const n of ['rain', 'snow', 'fog', 'dark', 'wind']) st[n] += (tgt[n] - st[n]) * k;
      uni.uTime.value = t; rain.visible = st.rain > 0.01; snow.visible = st.snow > 0.01;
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
    dispose() { parent.remove(group); rg.dispose(); sg.dispose(); rainMat.dispose(); snowMat.dispose(); dot.dispose(); }
  };
  return api;
}
