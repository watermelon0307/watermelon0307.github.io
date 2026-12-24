// 自訂繪圖的六個起點，和著色器前面自動加上的那一行（內建的數值、常用的小函式）。
//   自己寫的時候只要一個 vec3 draw(vec2 uv)：uv 從左下角 0 到右上角 1，回傳紅綠藍（0～1）。也收 Shadertoy 的 mainImage 寫法。
//   可以用：u_time 秒數、u_res 畫面大小、u_mouse 手指或滑鼠（0～1）、u_down 按著是 1、u_data 資料（0～1）、u_num 資料原本的數字、
//          u_a／u_b／u_c 主題的三個顏色、u_bg 底色、u_ink 字的顏色；小函式 hash、noise、fbm、spot
// 整段寫在同一行：這樣編譯失敗時，行號減一就是使用者自己寫的那一行
export const HEAD = [
  'precision highp float;uniform vec2 u_res;uniform float u_time;uniform vec2 u_mouse;uniform float u_down;uniform float u_data;uniform float u_num;uniform vec3 u_a;uniform vec3 u_b;uniform vec3 u_c;uniform vec3 u_bg;uniform vec3 u_ink;varying vec2 v_uv;',
  'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
  'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
  'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(17.,9.);a*=.5;}return v;}',
  'vec2 spot(vec2 uv){return (uv-.5)*vec2(u_res.x/u_res.y,1.);}'
].join('');

const code = (s) => s.trim().replace(/^ {4}/gm, '');
export const STARTS = [
  { id: 'aurora', name: '極光', code: code(`
    vec3 draw(vec2 uv) {
      float t = u_time * 0.12;
      float wave = fbm(vec2(uv.x * 2.4 + t, t * 1.6));
      float height = 0.2 + wave * 0.6;
      float light = smoothstep(0.55, 0.0, uv.y - height) * smoothstep(-0.3, 0.0, uv.y - height + 0.3);
      float curtain = 0.6 + 0.4 * noise(vec2(uv.x * 22.0 + t * 6.0, uv.y * 1.5 - t));
      vec3 night = mix(vec3(0.06, 0.1, 0.17), vec3(0.1, 0.16, 0.24), uv.y);
      vec3 color = mix(u_a, u_c, smoothstep(0.2, 0.9, wave));
      return mix(night, color, light * curtain);
    }`) },
  { id: 'ripple', name: '水波', code: code(`
    vec3 draw(vec2 uv) {
      vec2 p = spot(uv);
      vec2 touch = spot(u_mouse);
      float d = length(p - touch);
      float ring = sin(d * 38.0 - u_time * 2.4) * exp(-d * 2.6);
      float calm = sin((p.x + p.y) * 9.0 + u_time * 0.7) * 0.18;
      vec3 water = mix(u_a, u_b, 0.1 + 0.35 * (1.0 - uv.y) + calm * 0.2);
      water = mix(water, u_c, clamp(ring * 0.9 + calm * 0.4, 0.0, 1.0));
      return mix(water, u_b, clamp(-ring * 0.35, 0.0, 1.0));
    }`) },
  { id: 'melt', name: '融化起司', code: code(`
    float blob(vec2 p, vec2 at, float r) { return r * r / (dot(p - at, p - at) + 0.0008); }
    vec3 draw(vec2 uv) {
      vec2 p = spot(uv);
      float t = u_time * 0.35;
      float m = blob(p, vec2(sin(t) * 0.5, cos(t * 1.3) * 0.26), 0.17);
      m += blob(p, vec2(cos(t * 0.8) * 0.42, sin(t * 1.1) * 0.3), 0.15);
      m += blob(p, vec2(sin(t * 1.4 + 2.0) * 0.6, sin(t * 0.7) * 0.22), 0.13);
      m += blob(p, spot(u_mouse), 0.12);
      float edge = smoothstep(0.92, 1.06, m);
      float shine = smoothstep(1.3, 3.4, m);
      return mix(u_bg, mix(u_a, u_c, shine), edge);
    }`) },
  { id: 'stars', name: '星空', code: code(`
    vec3 draw(vec2 uv) {
      vec3 sky = mix(vec3(0.05, 0.07, 0.16), vec3(0.16, 0.14, 0.32), uv.y + 0.25 * fbm(uv * 3.0));
      for (int i = 0; i < 3; i++) {
        float size = 9.0 + float(i) * 9.0;
        vec2 p = spot(uv) * size + vec2(u_time * (0.05 + 0.04 * float(i)), float(i) * 7.0);
        vec2 cell = floor(p);
        float luck = hash(cell);
        vec2 at = fract(p) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6;
        float twinkle = 0.55 + 0.45 * sin(u_time * (1.0 + luck * 3.0) + luck * 40.0);
        sky += step(0.62, luck) * twinkle * smoothstep(0.09, 0.0, length(at)) * mix(vec3(1.0), u_a, luck * 0.6);
      }
      return sky;
    }`) },
  { id: 'level', name: '水位（跟著資料）', code: code(`
    vec3 draw(vec2 uv) {
      float slow = sin(uv.x * 7.0 + u_time * 1.1) * 0.014;
      float quick = sin(uv.x * 13.0 - u_time * 1.7) * 0.009;
      float top = mix(0.06, 0.94, u_data);
      float back = smoothstep(0.006, -0.006, uv.y - top - quick - 0.02);
      float front = smoothstep(0.006, -0.006, uv.y - top - slow);
      vec3 color = mix(u_bg, u_b, back * 0.55);
      return mix(color, mix(u_a, u_c, uv.y * 0.5), front);
    }`) },
  { id: 'silk', name: '流動漸層', code: code(`
    vec3 draw(vec2 uv) {
      vec2 p = spot(uv) * 1.6 + (u_mouse - 0.5) * 0.4;
      float t = u_time * 0.08;
      vec2 q = vec2(fbm(p + t), fbm(p + vec2(4.2, 1.3) - t));
      float n = fbm(p + q * 1.7 + t);
      vec3 color = mix(u_a, u_b, smoothstep(0.2, 0.8, n));
      color = mix(color, u_c, smoothstep(0.35, 0.85, q.x));
      return mix(color, u_bg, smoothstep(0.55, 0.95, q.y) * 0.5);
    }`) }
];
/** 使用者的程式 → 可以編譯的整份。行號只差一行 */
export function wrapCode(src) {
  const text = String(src || '').replace(/\r\n?/g, '\n');
  if (/\bvoid\s+mainImage\s*\(/.test(text)) return `${HEAD}\n${text.replace(/\biTime\b/g, 'u_time').replace(/\biResolution\b/g, 'vec3(u_res,1.)').replace(/\biMouse\b/g, 'vec4(u_mouse*u_res,u_down,0.)')}\nvoid main(){vec4 c=vec4(0.);mainImage(c,v_uv*u_res);gl_FragColor=vec4(c.rgb,1.);}`;
  return `${HEAD}\n${text}\nvoid main(){gl_FragColor=vec4(clamp(draw(v_uv),0.,1.),1.);}`;
}
// 顯示卡給的英文訊息 → 白話。只翻常見的，其他的照實說這一行不對
const SAY = [
  [/'(.+?)'.*undeclared identifier/i, (m) => `沒有「${m[1]}」這個名稱`], [/'(.+?)'.*no matching (?:overloaded )?function/i, (m) => `「${m[1]}」這個函式不存在，或給它的東西不對`], [/'(.+?)'.*redefinition/i, (m) => `「${m[1]}」取名重複了`],
  [/syntax error/i, () => '寫法不對，看看有沒有少了分號或括號'], [/cannot convert|dimension mismatch|wrong operand types|not a constructor|constructor/i, () => '左右兩邊的種類不一樣，例如 vec3 要給三個數字、小數要寫成 1.0'], [/l-value|const/i, () => '這個值不能改'], [/missing return|return/i, () => '少了回傳值，或回傳的種類不對']
];
/** 編譯失敗的訊息 → { line, text }；line 是使用者自己寫的第幾行 */
export function explain(log, src) {
  const total = String(src || '').split('\n').length, m = /ERROR:\s*\d+:(\d+):\s*([^\n\0]*)/.exec(log || ''), raw = m ? m[2] : String(log || ''), hit = SAY.map(([re, fn]) => [re.exec(raw), fn]).find(([x]) => x);
  if (!/\bdraw\s*\(|\bmainImage\s*\(/.test(src || '')) return { line: 0, text: '要有一個 vec3 draw(vec2 uv)' };
  return { line: m ? Math.max(1, Math.min(total, +m[1] - 1)) : 0, text: hit ? hit[1](hit[0]) : '這裡編譯不過' };
}
