// O cenário atrás das prateleiras: uma floresta com um rio descendo, vista por uma janela de estufa.
// É tudo desenhado por conta (sem foto, sem arquivo): a floresta é pintada numa imagem pequena, de propósito
// fora de foco, e a janela é desenhada por cima em perspectiva de verdade, acompanhando a câmera.
// A hora do dia segue o relógio de quem assiste: névoa clara de dia, luz dourada ao entardecer, lua e vaga-lumes à noite.
import * as THREE from '../vendor/three.module.js';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';

const NOISE = /* glsl */`
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

// ---------- a floresta: um vale em 3D de verdade ----------
// Um rio que desce a encosta em degraus, de uma queda lá no fundo até logo atrás da janela; árvores dos dois
// lados; paredões na névoa. É filmado pela mesma câmera da cena, numa imagem pequena, e depois desfocado:
// o foco da lente está nos potes, então o fundo fica macio como numa foto, e se desloca certo quando a câmera anda.
const SKY_FS = /* glsl */`
precision highp float; varying vec2 vNdc;
uniform mat4 uInvProj, uCamWorld; uniform vec3 uSkyTop, uSkyLow, uLight, uSunDir;
void main() {
  vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0); vec3 dir = normalize((uCamWorld * vec4(normalize(v.xyz / v.w), 0.0)).xyz);
  vec3 col = mix(uSkyLow, uSkyTop, smoothstep(-0.02, 0.55, dir.y));
  float s = max(dot(dir, uSunDir), 0.0);
  col += uLight * (pow(s, 900.0) * 14.0 + pow(s, 60.0) * 1.1 + pow(s, 7.0) * 0.4);
  gl_FragColor = vec4(col, 1.0);
}`;
const RIVER_VS = /* glsl */`
attribute float aFoam; varying vec2 vUv; varying float vFoam, vDist;
void main() { vUv = uv; vFoam = aFoam; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`;
const RIVER_FS = /* glsl */`
precision highp float; varying vec2 vUv; varying float vFoam, vDist;
uniform float uTime, uFogD; uniform vec3 uWater, uSkyLow, uLight, uFog;
${NOISE}
void main() {
  float u = vUv.x, a = vUv.y, t = uTime;
  float flow = fbm(vec2(u * 2.4, a * 0.5 + t * 0.9)), fine = fbm(vec2(u * 8.0, a * 1.6 + t * 2.0));
  // longe a água espelha o céu; perto deixa ver o fundo verde-escuro
  vec3 col = mix(uWater * 0.32, mix(uSkyLow, uFog, 0.5) * 0.8, smoothstep(6.0, 50.0, vDist) * 0.75 + 0.1) * (0.6 + 0.7 * flow);
  col += uLight * smoothstep(0.62, 0.88, fine) * (0.35 + 0.5 * flow);                           // brilhos correndo
  col += vec3(0.85, 1.0, 1.0) * (uFog * 0.7 + 0.08) * smoothstep(0.8, 1.0, abs(u)) * smoothstep(0.5, 0.8, flow) * 0.6;   // espuma nas margens
  // nas quedas a água vira véu branco, escorrido de cima para baixo
  float veil = fbm(vec2(u * 13.0, a * 3.0 + t * 3.2));
  float foam = smoothstep(0.3, 0.75, vFoam * (0.55 + 0.9 * veil));
  col = mix(col, vec3(0.92, 1.0, 1.0) * (uFog * 0.85 + uLight * 0.4 + 0.12), foam);
  col = mix(col, uFog, 1.0 - exp(-uFogD * uFogD * vDist * vDist));
  gl_FragColor = vec4(col, 1.0);
}`;
const FALL_FS = /* glsl */`
precision highp float; varying vec2 vUv; varying float vFoam, vDist;
uniform float uTime, uFogD; uniform vec3 uLight, uFog;
${NOISE}
void main() {
  float n = fbm(vec2(vUv.x * 9.0, vUv.y * 5.0 + uTime * 1.6)), edge = smoothstep(1.0, 0.45, abs(vUv.x));
  vec3 col = mix(uFog, vec3(1.0), 0.55) * (0.65 + 0.5 * n) + uLight * 0.12;
  col = mix(col, uFog, (1.0 - exp(-uFogD * uFogD * vDist * vDist)) * 0.75);
  gl_FragColor = vec4(col, edge * (0.55 + 0.45 * n));
}`;
const FLY_VS = /* glsl */`
attribute float aSeed; uniform float uTime, uSize; varying float vTw;
void main() {
  vec3 p = position + vec3(sin(uTime * (0.2 + aSeed * 0.3) + aSeed * 40.0), cos(uTime * (0.15 + aSeed * 0.2) + aSeed * 70.0) * 0.6, sin(uTime * 0.17 + aSeed * 90.0)) * 0.9;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  vTw = pow(0.5 + 0.5 * sin(uTime * (0.8 + aSeed * 1.7) + aSeed * 200.0), 2.0);
  gl_PointSize = uSize * (0.6 + aSeed) / max(1.0, -mv.z);
}`;
const FLY_FS = /* glsl */`
precision highp float; uniform vec3 uColor; uniform float uAmount; varying float vTw;
void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor * smoothstep(0.5, 0.15, d) * vTw * uAmount * 3.2, 1.0); }`;
const BLUR_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.2270;
  c += (texture2D(tMap, vUv + uStep * 1.3846).rgb + texture2D(tMap, vUv - uStep * 1.3846).rgb) * 0.3162;
  c += (texture2D(tMap, vUv + uStep * 3.2308).rgb + texture2D(tMap, vUv - uStep * 3.2308).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------- a composição final do fundo: floresta desfocada + raios de luz + janela da estufa ----------
const COMPOSE = /* glsl */`
precision highp float;
varying vec2 vNdc;
uniform sampler2D uForest;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uFog, uFrame, uWarm, uLight;
uniform float uBlur, uTime, uWinZ, uDim, uRays, uGlowK, uRain;
uniform vec2 uSunUv; uniform vec3 uSunDir;
${NOISE}
// Gotas no vidro: algumas escorrem, deixando rastro; outras, miúdas, ficam paradas. Cada gota entorta o que se vê através dela.
vec3 rainDrops(vec2 w, float t) {
  vec3 acc = vec3(0.0);
  for (int L = 0; L < 2; L++) {
    float sc = L == 0 ? 9.0 : 17.0, fl = float(L); vec2 g = w * vec2(sc, sc * 0.35);
    float colm = floor(g.x); g.y += t * (0.22 + 0.5 * hash(vec2(colm, 3.0 + fl))) + hash(vec2(colm, 9.0)) * 10.0;
    vec2 id = vec2(colm, floor(g.y)), f = fract(g) - 0.5;
    float on = step(0.5, hash(id + fl * 17.0));
    float cx = (hash(id + 2.0) - 0.5) * 0.5 + 0.1 * sin(g.y * 5.0 + colm);
    vec2 d = (f - vec2(cx, -0.2)) * vec2(1.0, 0.75);
    float m = smoothstep(0.2, 0.04, length(d)) * on;
    float tail = smoothstep(0.07, 0.0, abs(f.x - cx)) * smoothstep(-0.2, 0.5, f.y) * on * 0.3;
    acc += vec3(d * m, m + tail);
  }
  vec2 s = w * 44.0, si = floor(s), sf = fract(s) - 0.5; float h1 = hash(si); vec2 c2 = (vec2(hash(si + 1.0), hash(si + 2.0)) - 0.5) * 0.6;
  float sm = smoothstep(0.17, 0.04, length(sf - c2)) * step(0.72, h1);
  acc += vec3((sf - c2) * sm * 0.7, sm * 0.6);
  return acc;
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec4 v0 = uInvProj * vec4(vNdc, 1.0, 1.0); vec3 dir0 = normalize((uCamWorld * vec4(normalize(v0.xyz / v0.w), 0.0)).xyz);
  vec2 w0 = uCamPos.xy + dir0.xy * ((uWinZ - uCamPos.z) / dir0.z);
  vec3 wet = uRain > 0.01 ? rainDrops(w0, uTime) * uRain * (1.0 - uBlur * 0.75) : vec3(0.0);
  uv -= wet.xy * 0.05;
  vec3 col = texture2D(uForest, clamp(uv, 0.002, 0.998)).rgb;
  // raios de luz: o que é claro na direção do sol escorre para fora dele
  vec2 d = (uSunUv - uv) / 14.0; vec3 shafts = vec3(0.0); float wsum = 0.0; vec2 q = uv;
  for (int i = 0; i < 14; i++) { float w = 1.0 - float(i) / 14.0; vec3 s = texture2D(uForest, clamp(q, 0.002, 0.998)).rgb; shafts += max(s - 0.42, 0.0) * w; wsum += w; q += d; }
  col += shafts / wsum * uRays * 1.5 * mix(uLight, vec3(1.0), 0.4);

  // a janela: onde o raio de visão deste ponto cruza o plano do vidro
  vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0); vec3 dir = normalize((uCamWorld * vec4(normalize(v.xyz / v.w), 0.0)).xyz);
  float sg = max(dot(dir, uSunDir), 0.0); col += uLight * (pow(sg, 140.0) * 0.55 + pow(sg, 14.0) * 0.22) * uGlowK;      // a névoa acende na direção do sol
  float tw = (uWinZ - uCamPos.z) / dir.z; vec2 ww = uCamPos.xy + dir.xy * tw;
  float e = 0.004 + 0.05 * uBlur;                                   // quanto mais perto a câmera, mais fora de foco a janela
  vec2 pane = vec2(ww.x / 2.7 + 0.5, (ww.y + 1.55) / 3.5); vec2 pf = fract(pane);
  // vidro: embaçado embaixo de cada quadro e o reflexo morno das luzes de dentro
  float haze = smoothstep(0.42, 0.0, pf.y) * (0.5 + 0.5 * fbm(ww * 2.4)) + 0.04;
  col = mix(col, uFog * 0.85, clamp(haze * 0.3, 0.0, 1.0));
  for (int i = 0; i < 5; i++) { float fi = float(i); vec2 c = vec2(hash(vec2(fi, 11.0)) * 6.0 - 3.0, hash(vec2(fi, 12.0)) * 2.4 - 0.6); float r = 0.25 + hash(vec2(fi, 13.0)) * 0.35; col += uWarm * smoothstep(r, r * 0.3, length(ww - c)) * 0.014; }
  // caixilhos de aço escuro: montantes verticais e travessas
  float bx = abs(pf.x - 0.5) * 2.7, by = abs(pf.y - 0.5) * 3.5;
  float bar = max(smoothstep(1.35 - 0.02 - e, 1.35 - 0.02 + e, bx), smoothstep(1.75 - 0.018 - e, 1.75 - 0.018 + e, by));
  vec3 frame = uFrame * (0.7 + 0.5 * smoothstep(0.0, 1.0, pf.y)) + uFog * 0.04;
  col = mix(col, frame, bar * 0.42);
  // a gota brilha na borda, e lá fora a chuva cai em riscos finos
  col += (uFog * 0.5 + 0.03) * wet.z * 0.35;
  col += uFog * uRain * 0.05 * smoothstep(0.82, 1.0, noise(vec2(vNdc.x * 190.0 + vNdc.y * 14.0, vNdc.y * 5.0 + uTime * 13.0)));
  col *= uDim;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const QUAD_VS = /* glsl */`varying vec2 vUv; varying vec2 vNdc; void main() { vUv = uv; vNdc = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;

// Paletas por hora do dia. Entre uma e outra as cores são misturadas.
const C = (hex) => new THREE.Color(hex);
const SKIES = [
  { glow: 0.7, h: 0, fogD: 0.019, hemi: 1.0, sunI: 1.8, leaf: C(0x0c2a22), dim: 1, top: C(0x040a14), low: C(0x0d2b3e), fog: C(0x1a4553), light: C(0x8fb6ff).multiplyScalar(0.55), deep: C(0x020706), water: C(0x256b7c), sun: [0.34, 0.86], fire: 1.0, rays: 0.35, key: 0.75, rim: C(0x7fa8ff), rimI: 1.1, amb: 0.22 },
  { glow: 0.7, h: 5, fogD: 0.019, hemi: 1.0, sunI: 1.8, leaf: C(0x0c2a22), dim: 1, top: C(0x050c18), low: C(0x12324a), fog: C(0x214c5c), light: C(0x9bbcff).multiplyScalar(0.55), deep: C(0x020706), water: C(0x2a7385), sun: [0.3, 0.8], fire: 0.9, rays: 0.35, key: 0.75, rim: C(0x86acff), rimI: 1.1, amb: 0.22 },
  { h: 6.6, glow: 1.3, fogD: 0.021, hemi: 1.1, sunI: 2.6, leaf: C(0x2f5a44), dim: 0.68, top: C(0x3a4a78), low: C(0xffc4a0), fog: C(0xb9a2b4), light: C(0xffd0a8).multiplyScalar(1.3), deep: C(0x0a1512), water: C(0x7fb5c0), sun: [-0.16, 0.13], fire: 0.25, rays: 1.4, key: 0.9, rim: C(0xffc6a0), rimI: 1.9, amb: 0.4 },
  { glow: 1.0, h: 9, fogD: 0.019, hemi: 1.25, sunI: 2.8, leaf: C(0x2a6e45), dim: 0.4, top: C(0x8fd3c8), low: C(0xe6f7ea), fog: C(0xb5e2d0), light: C(0xfff6d2).multiplyScalar(1.25), deep: C(0x0b2118), water: C(0x7fe3d2), sun: [-0.22, 0.86], fire: 0.18, rays: 1.0, key: 1.0, rim: C(0xf2fff0), rimI: 2.1, amb: 0.62 },
  { glow: 1.0, h: 16, fogD: 0.019, hemi: 1.25, sunI: 2.8, leaf: C(0x2a6e45), dim: 0.4, top: C(0x8ccfc9), low: C(0xe9f6e2), fog: C(0xb9e0cc), light: C(0xfff1c4).multiplyScalar(1.25), deep: C(0x0b2118), water: C(0x7fe0cf), sun: [0.28, 0.8], fire: 0.18, rays: 1.0, key: 1.0, rim: C(0xfff6e0), rimI: 2.1, amb: 0.62 },
  { h: 18.4, glow: 1.5, fogD: 0.017, hemi: 0.9, sunI: 3.0, leaf: C(0x2c3d30), dim: 0.72, top: C(0x2a2350), low: C(0xff8a55), fog: C(0x9a6a78), light: C(0xffb070).multiplyScalar(1.6), deep: C(0x0a0d10), water: C(0x8a8fb0), sun: [0.17, 0.12], fire: 0.4, rays: 1.6, key: 0.9, rim: C(0xffa870), rimI: 2.0, amb: 0.34 },
  { glow: 0.7, h: 20.2, fogD: 0.019, hemi: 1.0, sunI: 1.8, leaf: C(0x0c2a22), dim: 1, top: C(0x060d1a), low: C(0x163452), fog: C(0x234d60), light: C(0x94b8ff).multiplyScalar(0.55), deep: C(0x020706), water: C(0x286f80), sun: [0.38, 0.84], fire: 1.0, rays: 0.35, key: 0.75, rim: C(0x82aaff), rimI: 1.1, amb: 0.22 },
  { glow: 0.7, h: 24, fogD: 0.019, hemi: 1.0, sunI: 1.8, leaf: C(0x0c2a22), dim: 1, top: C(0x040a14), low: C(0x0d2b3e), fog: C(0x1a4553), light: C(0x8fb6ff).multiplyScalar(0.55), deep: C(0x020706), water: C(0x256b7c), sun: [0.34, 0.86], fire: 1.0, rays: 0.35, key: 0.75, rim: C(0x7fa8ff), rimI: 1.1, amb: 0.22 },
];
// O clima daquela hora: cores do fundo e quanta luz entra na sala.
export function skyAt(hour) {
  let i = 0; while (i < SKIES.length - 2 && SKIES[i + 1].h <= hour) i++;
  const a = SKIES[i], b = SKIES[i + 1], k = Math.min(1, Math.max(0, (hour - a.h) / (b.h - a.h))), s = k * k * (3 - 2 * k);
  const mix = (x, y) => x.clone().lerp(y, s), num = (x, y) => x + (y - x) * s;
  return { top: mix(a.top, b.top), low: mix(a.low, b.low), fog: mix(a.fog, b.fog), light: mix(a.light, b.light), deep: mix(a.deep, b.deep), water: mix(a.water, b.water), leaf: mix(a.leaf, b.leaf),
    sun: [num(a.sun[0], b.sun[0]), num(a.sun[1], b.sun[1])], glow: num(a.glow, b.glow), dim: num(a.dim, b.dim), fogD: num(a.fogD, b.fogD), hemi: num(a.hemi, b.hemi), sunI: num(a.sunI, b.sunI), fire: num(a.fire, b.fire), rays: num(a.rays, b.rays), key: num(a.key, b.key), rim: mix(a.rim, b.rim), rimI: num(a.rimI, b.rimI), amb: num(a.amb, b.amb) };
}

// Sorteio que dá sempre o mesmo resultado: todo mundo vê a mesma floresta.
function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const NEAR = 4, FAR = 66, STEP = 5.2, DROP = 1.2;                   // o vale começa 4 m atrás da origem; um degrau a cada 5 m
const riverX = (a) => 3.4 * Math.sin(a * 0.105 + 0.5) * Math.min(1, a / 12) + 1.2 * Math.sin(a * 0.23 + 2.0) * Math.min(1, a / 20);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const riverY = (a) => { const s = Math.max(0, a) / STEP; return -3.35 + (Math.floor(s) + smooth(0.78, 1.0, s - Math.floor(s))) * DROP + a * 0.012; };
function buildForest() {
  const scene = new THREE.Scene(), rnd = seeded(20261224), lam = (o) => new THREE.MeshLambertMaterial(o);
  // ondulação do terreno (ruído simples e repetível)
  const hn = (x, z) => Math.sin(x * 0.31 + 1.3) * Math.cos(z * 0.27 + 0.4) * 0.5 + Math.sin(x * 0.83 + z * 0.61) * 0.25 + Math.sin(x * 1.7 - z * 1.3 + 2.0) * 0.12;
  const ground = (x, z) => { const a = -z - NEAR, dx = Math.abs(x - riverX(a)); return riverY(a) + smooth(1.6, 3.4, dx) * 0.55 + Math.pow(Math.max(dx - 2.4, 0), 1.22) * 0.34 + hn(x, z) * smooth(2, 7, dx) * 0.9; };

  // chão do vale, com musgo e terra
  const g = new THREE.PlaneGeometry(110, 74, 110, 74); g.rotateX(-Math.PI / 2); g.translate(0, 0, -NEAR - 34);
  const pos = g.attributes.position, colr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, ground(x, z));
    const m = 0.5 + 0.5 * Math.sin(x * 1.9 + z * 0.7) * Math.cos(z * 1.3 - x * 0.4), wet = 1 - smooth(1.8, 5, Math.abs(x - riverX(-z - NEAR)));
    colr[i * 3] = 0.1 + 0.09 * m + wet * 0.04; colr[i * 3 + 1] = 0.13 + 0.14 * m + wet * 0.02; colr[i * 3 + 2] = 0.08 + 0.05 * m + wet * 0.04;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.computeVertexNormals();
  const groundMat = lam({ vertexColors: true }); scene.add(new THREE.Mesh(g, groundMat));

  // o rio: uma fita que acompanha o leito, com espuma nos degraus
  const P = [], UV = [], F = [], I = []; let n = 0;
  for (let a = -3; a <= FAR - NEAR; a += 0.26, n++) {
    const s = Math.max(0, a) / STEP, f = s - Math.floor(s), cx = riverX(a), y = riverY(a) + 0.05, half = 1.95 + 0.25 * Math.sin(a * 0.4);
    const foam = Math.max(smooth(0.72, 0.84, f), (1 - smooth(0.0, 0.1, f)) * (a > STEP * 0.8 ? 0.9 : 0));        // o véu da queda e a espuma logo depois dela
    P.push(cx - half, y, -a - NEAR, cx + half, y, -a - NEAR); UV.push(-1, a, 1, a); F.push(foam, foam);
    if (n) { const k = n * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); rg.setAttribute('aFoam', new THREE.Float32BufferAttribute(F, 1)); rg.setIndex(I);
  const wu = { uTime: { value: 0 }, uFogD: { value: 0.03 }, uWater: { value: C(0) }, uSkyLow: { value: C(0) }, uLight: { value: C(0) }, uFog: { value: C(0) } };
  scene.add(new THREE.Mesh(rg, new THREE.ShaderMaterial({ vertexShader: RIVER_VS, fragmentShader: RIVER_FS, uniforms: wu, side: THREE.DoubleSide })));
  // a queda no fundo, despencando do paredão, e o véu de cada degrau
  const aEnd = FAR - NEAR, fallMat = new THREE.ShaderMaterial({ vertexShader: RIVER_VS, fragmentShader: FALL_FS, uniforms: wu, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const fg = new THREE.PlaneGeometry(4.4, 30); fg.setAttribute('aFoam', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
  fg.attributes.uv.array.set([-1, 6, 1, 6, -1, 0, 1, 0]);
  const fall = new THREE.Mesh(fg, fallMat); fall.position.set(riverX(aEnd), riverY(aEnd) + 15, -FAR - 0.4); scene.add(fall);

  // paredões de pedra na névoa
  const rock = lam({ color: 0x7d8a86 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(170, 70, 12), rock); wall.position.set(0, riverY(aEnd) + 14, -FAR - 7); scene.add(wall);
  for (const [x, z, w, h] of [[-46, -84, 30, 74], [40, -92, 36, 92], [-12, -110, 44, 66], [78, -70, 26, 58], [-84, -66, 28, 52]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.32, w * 0.6, h, 7), rock); m.position.set(x, h / 2 - 10, z); m.rotation.y = x; scene.add(m);
  }

  // árvores: pinheiros (cones empilhados) e folhosas (copas redondas), nas duas encostas
  const trunkG = new THREE.CylinderGeometry(0.55, 1, 1, 6); trunkG.translate(0, 0.5, 0);
  const coneG = new THREE.ConeGeometry(1, 1, 7); coneG.translate(0, 0.5, 0);
  const blobG = new THREE.IcosahedronGeometry(1, 2);
  { const bp = blobG.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), k = 1 + 0.22 * Math.sin(x * 5.1 + y * 3.3) * Math.cos(z * 4.7 + y * 2.1) + 0.12 * Math.sin(x * 11 + z * 9); bp.setXYZ(i, x * k, y * k * (y < 0 ? 0.6 : 1), z * k); } blobG.computeVertexNormals(); }
  const N = 260, trunks = new THREE.InstancedMesh(trunkG, lam({ color: 0x2b211a }), N), cones = new THREE.InstancedMesh(coneG, lam({ color: 0xffffff }), N * 4), blobs = new THREE.InstancedMesh(blobG, lam({ color: 0xffffff }), N * 4 + 320);
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), eu = new THREE.Euler(), tint = new THREE.Color();
  let nc = 0, nb = 0, ntr = 0;
  const leaf = (dark) => tint.setRGB(0.06 + rnd() * 0.07 + dark * 0.02, 0.2 + rnd() * 0.2, 0.09 + rnd() * 0.08);
  for (let i = 0; i < N; i++) {
    const z = -NEAR - 1.5 - Math.pow(rnd(), 0.8) * (FAR - NEAR - 4), a = -z - NEAR, side = rnd() < 0.5 ? -1 : 1;
    const clear = 3.4 + Math.max(0, 9 - a) * 0.9;                   // perto da janela as árvores ficam mais para os lados
    const x = riverX(a) + side * (clear + Math.pow(rnd(), 1.5) * 34), y = ground(x, z) - 0.3, h = 9 + rnd() * 10, r = 0.22 + rnd() * 0.3;
    eu.set((rnd() - 0.5) * 0.08, rnd() * 6, (rnd() - 0.5) * 0.08); qt.setFromEuler(eu);
    m4.compose(pv.set(x, y, z), qt, sc.set(r, h, r)); trunks.setMatrixAt(ntr++, m4);
    if (rnd() < 0.62) {                                               // pinheiro
      const tiers = 3 + (rnd() < 0.5 ? 1 : 0), start = h * (0.28 + rnd() * 0.14);
      for (let k = 0; k < tiers; k++) { const f = k / tiers, w = (2.6 + rnd() * 0.8) * (1 - f * 0.62), hh = (h * 1.12 - start) / tiers * 1.7; m4.compose(pv.set(x, y + start + f * (h * 1.05 - start), z), qt, sc.set(w, hh, w)); cones.setMatrixAt(nc, m4); cones.setColorAt(nc++, leaf(0)); }
    } else {                                                          // folhosa
      for (let k = 0; k < 4; k++) { const w = 2.2 + rnd() * 1.9; m4.compose(pv.set(x + (rnd() - 0.5) * 3.4, y + h * (0.78 + rnd() * 0.3), z + (rnd() - 0.5) * 3.4), qt, sc.set(w, w * (0.62 + rnd() * 0.25), w)); blobs.setMatrixAt(nb, m4); blobs.setColorAt(nb++, leaf(1)); }
    }
  }
  // arbustos e samambaias pelo chão, pedras no leito do rio
  for (let i = 0; i < 260; i++) {
    const z = -NEAR - 0.5 - rnd() * (FAR - NEAR - 6), a = -z - NEAR, x = riverX(a) + (rnd() < 0.5 ? -1 : 1) * (2.4 + Math.pow(rnd(), 1.6) * 22), w = 0.35 + rnd() * rnd() * 1.3;
    eu.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); qt.setFromEuler(eu); m4.compose(pv.set(x, ground(x, z) + w * 0.1, z), qt, sc.set(w * (0.9 + rnd() * 0.8), w * (0.45 + rnd() * 0.3), w * (0.9 + rnd() * 0.8))); blobs.setMatrixAt(nb, m4); blobs.setColorAt(nb++, tint.setRGB(0.08 + rnd() * 0.08, 0.28 + rnd() * 0.22, 0.1 + rnd() * 0.06));
  }
  const stones = new THREE.InstancedMesh(blobG, lam({ color: 0xffffff }), 90);
  for (let i = 0; i < 90; i++) {
    const edge = i < 40, a = edge ? (Math.floor(rnd() * 11) + 0.8 + rnd() * 0.12) * STEP : rnd() * (FAR - NEAR - 2), w = edge ? 0.35 + rnd() * 0.55 : 0.18 + rnd() * 0.4;
    const x = riverX(a) + (rnd() < 0.4 ? (rnd() - 0.5) * 3.2 : (rnd() < 0.5 ? -1 : 1) * (1.7 + rnd() * 1.1));
    eu.set(rnd() * 0.6, rnd() * 6, rnd() * 0.6); qt.setFromEuler(eu); m4.compose(pv.set(x, riverY(a) + w * 0.15, -a - NEAR), qt, sc.set(w * (1.1 + rnd() * 0.6), w * 0.62, w)); stones.setMatrixAt(i, m4);
    stones.setColorAt(i, tint.setRGB(0.2 + rnd() * 0.08, 0.24 + rnd() * 0.1, 0.22 + rnd() * 0.06));
  }
  trunks.count = ntr; cones.count = nc; blobs.count = nb;
  for (const m of [trunks, cones, blobs, stones]) { m.frustumCulled = false; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); }

  // feixes de luz descendo entre as árvores: cartões claros, somados à cena
  const beamU = { uColor: { value: C(0xffffff) }, uAmount: { value: 1 }, uTime: { value: 0 } };
  const beamMat = new THREE.ShaderMaterial({ uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'precision highp float; varying vec2 vUv; uniform vec3 uColor; uniform float uAmount, uTime; void main() { float a = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x); a *= smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y); a *= 0.75 + 0.25 * sin(uTime * 0.25 + vUv.y * 5.0 + vUv.x * 9.0); gl_FragColor = vec4(uColor * a * uAmount, 1.0); }' });
  const beams = new THREE.Group(); scene.add(beams);
  for (let i = 0; i < 14; i++) {
    const a = 5 + rnd() * 42, w = 1.2 + rnd() * 3.6, b = new THREE.Mesh(new THREE.PlaneGeometry(w, 34), beamMat);
    b.position.set(riverX(a) + (rnd() - 0.5) * 24, riverY(a) + 13, -a - NEAR); beams.add(b);
  }

  // vaga-lumes (de noite) e poeira de luz (de dia)
  const fp = new Float32Array(170 * 3), fs = new Float32Array(170);
  for (let i = 0; i < 170; i++) { const a = rnd() * 40, x = riverX(a) + (rnd() - 0.5) * 26, z = -a - NEAR; fp[i * 3] = x; fp[i * 3 + 1] = ground(x, z) + 0.6 + rnd() * 5; fp[i * 3 + 2] = z; fs[i] = rnd(); }
  const flyG = new THREE.BufferGeometry(); flyG.setAttribute('position', new THREE.BufferAttribute(fp, 3)); flyG.setAttribute('aSeed', new THREE.BufferAttribute(fs, 1));
  const flyU = { uTime: { value: 0 }, uSize: { value: 105 }, uColor: { value: C(0xc8ff66) }, uAmount: { value: 1 } };
  const flies = new THREE.Points(flyG, new THREE.ShaderMaterial({ vertexShader: FLY_VS, fragmentShader: FLY_FS, uniforms: flyU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); flies.frustumCulled = false; scene.add(flies);

  // um bando de pássaros que cruza o vale de vez em quando, de dia
  const birdG = new THREE.BufferGeometry(); birdG.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0.25, 0, 0, 0, 0.25, 0, 0, -0.25, 1, 0.25, 0, 0, 0, -0.25, 0, 0, 0.25], 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x141c1a, side: THREE.DoubleSide }), flock = new THREE.Group(); flock.visible = false; scene.add(flock);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(birdG, birdMat); b.position.set(-i * 1.5 - (i % 2) * 0.6, (i % 3) * 0.9 - i * 0.2, (i % 2 ? 1 : -1) * i * 0.9); b.scale.setScalar(0.55 + rnd() * 0.2); b.userData.ph = rnd() * 6; flock.add(b); }

  const hemi = new THREE.HemisphereLight(0xffffff, 0x223322, 1), sun = new THREE.DirectionalLight(0xffffff, 2); scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.FogExp2(0x88aaaa, 0.03);
  return { scene, wu, flyU, beamU, beams, hemi, sun, groundMat, rock, flock, stoneMat: stones.material, leafMats: [cones.material, blobs.material] };
}

const GRAY = new THREE.Color(), RAIN_TINT = new THREE.Color(0x6f8a96);
// Chove ou não? Sai da data e do período do dia, então todo mundo vê o mesmo tempo ao mesmo tempo.
export function weatherAt(date) {
  const seed = date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate() + Math.floor(date.getHours() / 6) * 0.25;
  const r = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
  return r < 0.24 ? 0.55 + (r / 0.24) * 0.45 : 0;
}
export function createBackdrop(renderer) {
  const W = 640, H = 360, opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const BW = W / 2, BH = H / 2;                                      // o desfoque trabalha em metade do tamanho: mais macio e mais barato
  const rtA = new THREE.WebGLRenderTarget(W, H, Object.assign({ depthBuffer: true }, opts)), rtB = new THREE.WebGLRenderTarget(BW, BH, Object.assign({ depthBuffer: false }, opts)), rtC = new THREE.WebGLRenderTarget(BW, BH, Object.assign({ depthBuffer: false }, opts));
  const quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.Camera();
  const f = buildForest();
  const cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.5, 400);
  // céu: desenhado primeiro, por trás de tudo
  const su = { uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uSkyTop: { value: C(0) }, uSkyLow: { value: C(0) }, uLight: { value: C(0) }, uSunDir: { value: new THREE.Vector3(0, 0.3, -1) } };
  const skyMesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: SKY_FS, uniforms: su, depthTest: false, depthWrite: false })); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10; f.scene.add(skyMesh);
  // desfoque em duas passadas
  const bu = { tMap: { value: null }, uStep: { value: new THREE.Vector2() } };
  const blurScene = new THREE.Scene(); blurScene.add(new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: BLUR_FS, uniforms: bu, depthTest: false, depthWrite: false })));
  const cu = { uForest: { value: rtC.texture }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uFog: { value: C(0) }, uFrame: { value: C(0x0e1a18) }, uWarm: { value: C(0xffc58a) }, uLight: { value: C(0) },
    uBlur: { value: 0 }, uTime: { value: 0 }, uWinZ: { value: -1.9 }, uDim: { value: 1 }, uRays: { value: 1 }, uGlowK: { value: 1 }, uRain: { value: 0 }, uSunUv: { value: new THREE.Vector2(0.5, 0.8) }, uSunDir: { value: new THREE.Vector3(0, 0.3, -1) } };
  const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: COMPOSE, uniforms: cu, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -1000;
  let sky = skyAt(12), frame = 0; const v3 = new THREE.Vector3(), sunDir = new THREE.Vector3(), birds = {};
  return {
    mesh, get sky() { return sky; },
    // hour: 0 a 24. A floresta é filmada pela câmera da cena a cada quadro, pequena, e desfocada.
    // rain: 0 (seco) a 1 (chuva forte). Com chuva o vale fica mais fechado e escuro e o sol some.
    update(now, hour, camera, dim, skip, rain) {
      if (dim === undefined) dim = 1;
      rain = rain || 0;
      sky = skyAt(hour);
      const t = now / 1000;
      sunDir.set(sky.sun[0] * 1.5, sky.sun[1], -1).normalize();
      sky.fogD *= 1 + rain * 0.9; sky.rays *= 1 - rain * 0.9; sky.glow *= 1 - rain * 0.85; sky.sunI *= 1 - rain * 0.6; sky.dim *= 1 - rain * 0.22; sky.fire *= 1 - rain * 0.8; sky.key *= 1 - rain * 0.12; sky.amb *= 1 - rain * 0.2; sky.rimI *= 1 - rain * 0.4;
      sky.fog.lerp(GRAY.copy(sky.fog).multiplyScalar(0.8).lerp(RAIN_TINT, 0.25), rain * 0.7); sky.low.lerp(sky.fog, rain * 0.7); sky.top.lerp(sky.fog, rain * 0.5);
      f.scene.fog.color.copy(sky.fog); f.scene.fog.density = sky.fogD;
      f.hemi.color.copy(sky.low).lerp(sky.light, 0.3); f.hemi.groundColor.copy(sky.deep).lerp(sky.leaf, 0.5); f.hemi.intensity = sky.hemi;
      f.sun.color.copy(sky.light); f.sun.intensity = sky.sunI; f.sun.position.copy(sunDir).multiplyScalar(60); f.sun.target.position.set(0, 0, -20);
      for (const m of f.leafMats) m.color.copy(sky.leaf).multiplyScalar(3.2);
      f.groundMat.color.copy(sky.leaf).lerp(sky.fog, 0.25).multiplyScalar(1.7); f.rock.color.copy(sky.fog).lerp(sky.low, 0.4);
      f.wu.uTime.value = t; f.wu.uFogD.value = sky.fogD; f.wu.uWater.value.copy(sky.water); f.wu.uSkyLow.value.copy(sky.low); f.wu.uLight.value.copy(sky.light); f.wu.uFog.value.copy(sky.fog);
      f.beamU.uTime.value = t; f.beamU.uColor.value.copy(sky.light); f.beamU.uAmount.value = sky.rays * 0.11; for (const b of f.beams.children) b.rotation.z = Math.atan2(sunDir.x, sunDir.y) * 0.9;
      f.stoneMat.color.copy(sky.fog).lerp(sky.leaf, 0.35).multiplyScalar(1.6);
      // pássaros: saem de um lado, levam uns 25 s para cruzar, e depois o céu fica vazio por um tempo
      if (!birds.until || t > birds.until) { birds.from = t + 20 + Math.random() * 50; birds.until = birds.from + 26; birds.dir = Math.random() < 0.5 ? 1 : -1; birds.y = 9 + Math.random() * 8; birds.z = -24 - Math.random() * 22; }
      const bk = (t - birds.from) / 26; f.flock.visible = bk > 0 && bk < 1 && sky.fire < 0.6 && rain < 0.3;
      if (f.flock.visible) { f.flock.position.set((bk - 0.5) * 80 * birds.dir, birds.y + Math.sin(bk * 9) * 0.8, birds.z); f.flock.scale.x = birds.dir; for (const b of f.flock.children) b.scale.y = Math.sin(t * 9 + b.userData.ph) * b.scale.x * 1.2; }
      f.flyU.uTime.value = t; f.flyU.uAmount.value = sky.fire; f.flyU.uColor.value.setHex(0xc8ff66).lerp(sky.light, 1 - sky.fire);
      cam.fov = camera.fov; cam.aspect = camera.aspect; cam.position.copy(camera.position); cam.quaternion.copy(camera.quaternion); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      su.uInvProj.value.copy(cam.projectionMatrixInverse); su.uCamWorld.value.copy(cam.matrixWorld); su.uSkyTop.value.copy(sky.top); su.uSkyLow.value.copy(sky.low); su.uLight.value.copy(sky.light); su.uSunDir.value.copy(sunDir);
      const blur = Math.min(1, Math.max(0, 1.5 / Math.max(0.6, camera.position.z) - 0.1)), rounds = blur > 0.45 ? 3 : 2;
      if (mesh.visible && !(skip && ++frame % skip)) {
      const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = true;
      const clip = renderer.localClippingEnabled; renderer.localClippingEnabled = false;
      renderer.setRenderTarget(rtA); renderer.render(f.scene, cam);
      // cada rodada: uma passada na horizontal e outra na vertical, com o passo um pouco maior a cada vez
      for (let i = 0; i < rounds; i++) {
        const k = 1 + i * (0.6 + blur * 0.7);
        bu.tMap.value = (i ? rtC : rtA).texture; bu.uStep.value.set(k / BW, 0); renderer.setRenderTarget(rtB); renderer.render(blurScene, flat);
        bu.tMap.value = rtB.texture; bu.uStep.value.set(0, k / BH); renderer.setRenderTarget(rtC); renderer.render(blurScene, flat);
      }
      renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.localClippingEnabled = clip;
      }
      cu.uInvProj.value.copy(camera.projectionMatrixInverse); cu.uCamWorld.value.copy(camera.matrixWorld); cu.uCamPos.value.copy(camera.position);
      cu.uFog.value.copy(sky.fog); cu.uLight.value.copy(sky.light); cu.uTime.value = t; cu.uDim.value = dim * sky.dim; cu.uBlur.value = blur; cu.uRays.value = sky.rays; cu.uGlowK.value = sky.glow; cu.uRain.value = rain;
      v3.copy(camera.position).addScaledVector(sunDir, 200).project(camera); cu.uSunUv.value.set(v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5); cu.uSunDir.value.copy(sunDir);
    },
    dispose() { rtA.dispose(); rtB.dispose(); rtC.dispose(); quad.dispose(); mesh.material.dispose(); },
  };
}

// ---------- acabamento da imagem ----------
// Brilho em volta do que emite luz, um leve escurecido nas bordas, sombras puxadas para o verde-azulado,
// altas luzes mornas e um grão fino. Tudo antes da conversão final de cor.
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.5 }, uGrain: { value: 0.01 }, uAberr: { value: 0.0006 }, uFade: { value: 1 }, uFrio: { value: new THREE.Vector3(0.86, 1.03, 1.08) }, uQuente: { value: new THREE.Vector3(1.06, 1, 0.92) }, uContraste: { value: 1.16 }, uCor: { value: 1.12 }, uLuz: { value: 1 }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float; varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain, uAberr, uFade, uContraste, uCor, uLuz; uniform vec3 uFrio, uQuente; uniform vec4 uFlash;
    float h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main() {
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      vec2 o = c * r2 * uAberr * 8.0;                                   // as bordas separam um nadinha as cores, como numa lente
      vec3 col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      col = 0.18 * pow(max(col, 0.0) / 0.18, vec3(uContraste)) * 0.9 * uLuz;                           // contraste: o escuro fica escuro
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * uFrio, smoothstep(0.35, 0.0, l) * 0.6);       // sombras frias
      col = mix(col, col * uQuente, smoothstep(0.5, 1.6, l) * 0.5);         // luzes mornas
      col = mix(vec3(l), col, uCor);                                                      // um pouco mais de cor
      col *= mix(1.0, 1.0 - uVignette, smoothstep(0.12, 0.62, r2 * 1.35));
      col += (h(vUv * vec2(1921.0, 1081.0) + fract(uTime) * 7.0) - 0.5) * uGrain * (0.35 + l);
      col += uFlash.rgb * uFlash.a * (0.25 + 0.75 * smoothstep(0.05, 0.6, r2 * 1.6));      // clarão colorido, mais forte nas bordas
      gl_FragColor = vec4(max(col, 0.0) * uFade, 1.0);
    }`,
};
// Sombra de contato: onde duas peças se encostam a luz do ambiente entra menos. Sai da profundidade da imagem, em meia resolução,
// com doze pontos em espiral por pixel e um desfoque que respeita as bordas.
class Contato extends Pass {
  constructor(camera) {
    super(); this.camera = camera; const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', prof = `
      uniform sampler2D tProf; uniform vec2 uNF; uniform vec2 uTan; varying vec2 vUv;
      float zv(vec2 u) { float d = texture2D(tProf, u).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
      vec3 pv(vec2 u) { float z = zv(u); return vec3((u * 2. - 1.) * uTan * z, -z); }`;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); const comum = { tProf: { value: null }, uNF: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() } };
    this.a = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: Object.assign({ uPx: { value: new THREE.Vector2() } }, comum), vertexShader: vs, fragmentShader: prof + `
      uniform vec2 uPx;
      void main() {
        vec3 p = pv(vUv); if (-p.z > 12.) { gl_FragColor = vec4(1.); return; }
        vec2 e = uPx; vec3 dx1 = pv(vUv + vec2(e.x, 0.)) - p, dx2 = p - pv(vUv - vec2(e.x, 0.)), dy1 = pv(vUv + vec2(0., e.y)) - p, dy2 = p - pv(vUv - vec2(0., e.y));
        vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
        float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, s = 0.; const float R = .13; vec2 r = R / (-p.z * uTan) * .5;
        for (int i = 0; i < 12; i++) { float k = (float(i) + .5) / 12., an = g + float(i) * 2.39996; vec3 v = pv(vUv + vec2(cos(an), sin(an)) * r * k) - p; float l = length(v) + 1e-4; s += max(0., dot(v, n) / l - .12) * smoothstep(R, R * .25, l); }
        gl_FragColor = vec4(vec3(clamp(1. - s / 12. * 2.3, 0., 1.)), 1.);
      }` });
    this.b = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: Object.assign({ tDiffuse: { value: null }, tAo: { value: null }, uPx: { value: new THREE.Vector2() } }, comum), vertexShader: vs, fragmentShader: prof + `
      uniform sampler2D tDiffuse, tAo; uniform vec2 uPx;
      void main() {
        float z = zv(vUv), s = 0., w = 0.; for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 u = vUv + (vec2(float(x), float(y)) - .5) * uPx; float p = max(1e-3, 1. - abs(zv(u) - z) * 28.); s += texture2D(tAo, u).r * p; w += p; }
        vec4 c = texture2D(tDiffuse, vUv); float a = mix(1., s / w, .85), l = dot(c.rgb, vec3(.2126, .7152, .0722)); a = mix(a, 1., smoothstep(.55, 1.6, l));      // o que tem luz própria não escurece
        gl_FragColor = vec4(c.rgb * mix(vec3(1.), vec3(a, pow(a, .97), pow(a, .93)), 1.), c.a);
      }` }); this.fa = new FullScreenQuad(this.a); this.fb = new FullScreenQuad(this.b);
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.a.uniforms.uPx.value.set(2 / w, 2 / h); this.b.uniforms.uPx.value.set(2 / w, 2 / h); }
  render(r, write, read) {
    const c = this.camera, t = Math.tan(c.fov * Math.PI / 360) / (c.zoom || 1), u = this.a.uniforms; u.uNF.value.set(c.near, c.far); u.uTan.value.set(t * c.aspect, t); u.tProf.value = read.depthTexture; this.b.uniforms.tDiffuse.value = read.texture; this.b.uniforms.tAo.value = this.rt.texture;
    r.setRenderTarget(this.rt); this.fa.render(r); r.setRenderTarget(this.renderToScreen ? null : write); this.fb.render(r);
  }
  dispose() { this.rt.dispose(); this.a.dispose(); this.b.dispose(); this.fa.dispose(); this.fb.dispose(); }
}
export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const make = (samples, prof) => { const t = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples }); if (prof) t.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType); return t; };
  let composer = null, bloom = null, finish = null, level = -1, contato = false;
  // nível 3 e 2: suavização cheia (a sombra de contato é opção à parte); 1: suavização menor; 0: sem acabamento nem suavização (é o nível das máquinas fracas)
  function build(q) {
    if (composer) { composer.dispose(); composer = null; }
    level = q;
    if (q === 0) return;
    composer = new EffectComposer(renderer, make(q >= 2 ? 4 : 2, contato));
    composer.addPass(new RenderPass(scene, camera)); if (contato) composer.addPass(new Contato(camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.5, 0.7, 1.0); composer.addPass(bloom);
    // teto na entrada do brilho: um reflexo de um pixel no vidro pode valer milhares e, borrado, virava um clarão na tela toda
    bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('65504.0', '4.0');
    finish = new ShaderPass(FINISH); composer.addPass(finish);
    composer.addPass(new OutputPass());
  }
  build(2);
  return {
    get level() { return level; }, setLevel(q, c = false) { contato = c && q > 0; build(q); }, get contato() { return contato; },
    get finish() { return finish; }, get bloom() { return bloom; },
    setSize(w, h, ratio) { size.set(Math.round(w * ratio), Math.round(h * ratio)); if (composer) { composer.setPixelRatio(ratio); composer.setSize(w, h); } },
    render(now) { if (!composer) return renderer.render(scene, camera); finish.uniforms.uTime.value = now / 1000; composer.render(); },
    dispose() { if (composer) composer.dispose(); },
  };
}

// ---------- materiais do pote ----------
const WORLD_VS = /* glsl */`
varying vec3 vW, vN, vL;
void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
// O líquido tem luz própria: mais forte no fundo, com veios claros subindo devagar, e mais denso nas bordas do vidro.
const LIQUID_FS = /* glsl */`
precision highp float; varying vec3 vW, vN, vL;
uniform vec3 uTint, uGlow; uniform float uLight, uTime, uSeed, uFlat;
${NOISE}
void main() {
  vec3 V = normalize(cameraPosition - vW); float ndv = abs(dot(normalize(vN), V));
  float h = mix(clamp(vL.y / 0.4 + 0.5, 0.0, 1.0), 1.0, uFlat);
  float ang = atan(vL.x, vL.z);
  float slow = fbm(vec2(ang * 1.6 + uSeed, h * 2.4 - uTime * 0.05));
  float caust = smoothstep(0.5, 0.82, fbm(vec2(ang * 4.0 + uSeed * 3.0 + slow, h * 6.0 - uTime * 0.16)));
  float deep = pow(1.0 - h, 1.7), edge = pow(1.0 - ndv, 2.2) * (1.0 - uFlat);
  float a = 0.035 + 0.13 * edge + 0.02 * slow + 0.05 * pow(1.0 - h, 2.0) + uFlat * 0.05;
  float low = pow(1.0 - h, 3.2);
  vec3 glow = uGlow * uLight * ((low * 0.42 + deep * 0.04 + 0.008) * (0.7 + 0.6 * slow) + caust * 0.05 * (1.0 - 0.7 * h) + edge * 0.07 + uFlat * 0.02);
  // a superfície: ondinhas claras que passeiam e a borda subindo no vidro
  vec2 sp = vL.xy * 15.0; float rip = smoothstep(0.52, 0.8, fbm(sp + vec2(uTime * 0.09, -uTime * 0.07) + uSeed)); float rr = length(vL.xy) / 0.1722;
  glow += uGlow * uLight * uFlat * (rip * 0.16 + pow(rr, 9.0) * 0.22); a += uFlat * (rip * 0.05 + pow(rr, 9.0) * 0.1);
  // a parede da frente quase não acende, para não pôr um véu sobre o rosto; a luz vem de trás e de baixo
  float front = gl_FrontFacing ? 1.0 : 0.0;
  glow *= mix(1.0, 0.16, front * (1.0 - uFlat)); a *= mix(1.0, 0.6, front * (1.0 - uFlat));
  gl_FragColor = vec4(uTint * (0.2 + 0.4 * min(uLight, 1.0)) * a + glow, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// O fundo visto através da água. Um cilindro cheio de água é uma lente: vira a cidade de lado e aperta ela no meio do pote.
// Para cada ponto, o raio que sai do olho entorta ao entrar na água, atravessa, entorta de novo ao sair e segue até a janela
// ou até o balcão; a cor vem de uma foto da sala vazia (fotografaSala, em cena.js). Quanto mais água no caminho, mais cor.
const FUNDO_VS = /* glsl */`
varying vec3 vW; varying vec4 vC;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = vec4(modelMatrix[3].xyz, length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FUNDO_FS = /* glsl */`
precision highp float; varying vec3 vW; varying vec4 vC;
uniform sampler2D tFundo; uniform mat4 uVP; uniform vec3 uTint; uniform float uLight, uTime, uSeed;
const float N1 = 1.22;                                       // a água de verdade é 1,33: um pouco menos deixa o fundo mais calmo
void main() {
  float R = 0.1722 * vC.w; vec3 rd = normalize(vW - cameraPosition), o = cameraPosition - vec3(vC.x, 0.0, vC.z);
  float a = dot(rd.xz, rd.xz), b = dot(o.xz, rd.xz), k = max(b * b - a * (dot(o.xz, o.xz) - R * R), 0.0);
  vec3 p = o + rd * ((-b - sqrt(k)) / a), n = vec3(p.x, 0.0, p.z) / R; float ndv = clamp(-dot(rd, n), 0.0, 1.0);
  n = normalize(n + vec3(0.0, 0.010 * sin(p.y * 46.0 / vC.w + uTime * 0.8 + uSeed) , 0.0));       // a água nunca está parada de todo
  vec3 d = refract(rd, n, 1.0 / N1); float L = max(-2.0 * dot(p.xz, d.xz) / dot(d.xz, d.xz), 0.0);
  p += d * L; vec3 m = -vec3(p.x, 0.0, p.z) / R, s = refract(d, normalize(m), N1); if (dot(s, s) < 0.5) s = reflect(d, normalize(m));
  p += vec3(vC.x, 0.0, vC.z);
  float t = s.z < -0.08 ? (-0.92 - p.z) / s.z : 9.0; float mesa = vC.y - 0.2805 * vC.w; if (s.y < 0.0) { float q = (mesa - p.y) / s.y; if (q > 0.0 && p.z + s.z * q > -0.42) t = min(t, q); }
  vec4 h = uVP * vec4(p + s * clamp(t, 0.0, 2.2), 1.0); vec2 u = h.xy / h.w * 0.5 + 0.5;
  vec3 fundo = min(texture2D(tFundo, u, 0.8).rgb, 4.0), tom = max(uTint / max(max(uTint.r, uTint.g), uTint.b), 0.14);
  float cheio = L / vC.w; fundo *= pow(tom, vec3(cheio * 1.15)); fundo *= mix(0.35, 1.0, smoothstep(0.0, 0.34, ndv));         // na beirada quase toda a luz escapa: a borda do pote é escura
  gl_FragColor = vec4(fundo, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// O vidro. O que se vê nele é reflexo: a sala do clima (clima.js) olhada pelo ângulo de cada ponto, com a posição do pote
// levada em conta, então nenhum pote repete o outro. Reflete a face de fora e, mais fraca e virada, a de dentro; é a
// distância entre as duas que dá a espessura. Na beirada o vidro escurece e ganha um fio de luz.
const GLASS_FS = /* glsl */`
precision highp float; varying vec3 vW, vN, vL;
uniform vec3 uKeyDir, uKeyCol, uRimDir, uRimCol, uEnv; uniform samplerCube tSala; uniform float uSala;
vec3 sala(vec3 p, vec3 d) { const vec3 B = vec3(2.6, 2.0, 2.6); p = clamp(p, -B * 0.85, B * 0.85); vec3 a = (B - p) / d, b = (-B - p) / d, m = max(a, b); vec3 q = p + d * min(m.x, min(m.y, m.z)); return min(textureCube(tSala, q / B * vec3(10.0, 6.0, 10.0), 0.6).rgb, 5.0); }
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float ndv = max(dot(N, V), 0.0), fr = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  float rosto = mix(1.0, 0.10, smoothstep(0.50, 0.78, ndv) * smoothstep(0.45, 0.1, abs(N.y)));       // no meio da parede fica o rosto: ali o reflexo quase some
  vec3 col = sala(vW, reflect(-V, N) + 1e-4) * rosto * min(fr * 1.5, 0.22) * uSala;
  vec3 M = vec3(-N.x, N.y, -N.z); col += sala(vW, reflect(-V, normalize(mix(M, -V, 0.12))) * vec3(-1.0, 1.0, 1.0) + 1e-4) * 0.022 * uSala * rosto * smoothstep(0.1, 0.5, ndv);
  vec3 H = normalize(uKeyDir + V); float s = max(dot(N, H), 0.0);
  col += uKeyCol * (pow(s, 700.0) * 0.8 + pow(s, 60.0) * 0.03);
  // a parede tem grossura: beirada escura, um fio claro por dentro dela e outro, fino, bem na silhueta
  float borda = smoothstep(0.30, 0.05, ndv), fio = smoothstep(0.17, 0.215, ndv) * smoothstep(0.30, 0.235, ndv), sil = smoothstep(0.10, 0.02, ndv);
  col += uEnv * (fio * 0.13 + sil * 0.10) + uRimCol * fio * 0.18;
  vec3 H2 = normalize(uRimDir + V); float s2 = max(dot(N, H2), 0.0);
  col += uRimCol * (pow(s2, 160.0) * 0.7 + pow(s2, 14.0) * 0.07);
  gl_FragColor = vec4(col, borda * (1.0 - fio) * 0.5);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// A luz que o pote deixa no balcão: um halo da cor da água e, quando há sol, o risco claro que a água junta do outro lado
// (é a mesma lente, agora com a luz do sol), com os veios andando. Fora do tampo nada é pintado.
const POCA_FS = /* glsl */`
precision highp float; varying vec3 vW; varying vec4 vC;
uniform vec3 uCor, uSolCor, uTint; uniform vec2 uSolDir; uniform float uTime, uSeed; uniform vec4 uLim;   // uLim: meia largura do tampo, fundo, frente, raio
${NOISE}
float veio(vec2 p) { float a = 0.0; for (int i = 0; i < 2; i++) { vec2 w = vec2(noise(p * 0.7 + uTime * 0.11 + uSeed), noise(p * 0.7 - uTime * 0.09 + 31.0)); float r = 1.0 - abs(2.0 * noise(p + w * 1.6) - 1.0); a += pow(r, 7.0) * (i == 0 ? 0.65 : 0.35); p = p * 1.9 + 7.0; } return a; }
void main() {
  if (abs(vW.x) > uLim.x || vW.z < uLim.y || vW.z > uLim.z) discard; vec2 p = (vW.xz - vC.xz) / vC.w; float r = length(p); if (r > uLim.w) discard;
  float fim = smoothstep(uLim.w, uLim.w * 0.72, r), halo = exp(-max(r - 0.2, 0.0) * 9.0) * fim, v = veio(p * 13.0);
  vec3 c = uCor * halo * (0.55 + 1.1 * v);
  float x = dot(p, uSolDir), y = dot(p, vec2(-uSolDir.y, uSolDir.x)), larg = 0.035 + 0.30 * abs(x - 0.36), foco = exp(-y * y / (larg * larg)) * 0.05 / larg, anda = smoothstep(0.17, 0.25, x) * exp(-max(x - 0.25, 0.0) * 2.6);
  float dentro = smoothstep(0.2, 0.14, abs(y)); vec3 tom = mix(vec3(1.0), uTint / max(uTint.g, uTint.b), 0.62);
  c += uSolCor * tom * anda * fim * (foco * 1.5 + dentro * (0.10 + 0.55 * v));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const NO_TINT = { value: new THREE.Vector4(1, 1, 1, 0) };
export function jarKit() {
  const time = { value: 0 };
  const glassU = { uKeyDir: { value: new THREE.Vector3(-0.4, 0.6, 0.7).normalize() }, uKeyCol: { value: C(0xfff0dc) }, uRimDir: { value: new THREE.Vector3(0.5, 0.4, -0.75).normalize() }, uRimCol: { value: C(0x9fd0ff) }, uEnv: { value: C(0xbfe9e0) }, tSala: { value: null }, uSala: { value: 1 } }, fundoU = { tFundo: { value: null }, uVP: { value: new THREE.Matrix4() } }, solU = { uSolCor: { value: C(0) }, uSolDir: { value: new THREE.Vector2(1, 0) } };
  const glass = new THREE.ShaderMaterial({ vertexShader: WORLD_VS, fragmentShader: GLASS_FS, uniforms: glassU, transparent: true, depthWrite: false, premultipliedAlpha: true });
  // bolhinhas: pontos que sobem encostados no vidro, cada um no seu passo
  const n = 34, pa = new Float32Array(n * 3), sa = new Float32Array(n), rnd = () => Math.random();
  for (let i = 0; i < n; i++) { pa[i * 3] = rnd() * Math.PI * 2; pa[i * 3 + 1] = rnd(); pa[i * 3 + 2] = 0.125 + rnd() * 0.04; sa[i] = 0.35 + rnd() ** 2 * 0.65; }
  const fizzG = new THREE.BufferGeometry(); fizzG.setAttribute('position', new THREE.BufferAttribute(pa, 3)); fizzG.setAttribute('aS', new THREE.BufferAttribute(sa, 1));
  return {
    time, glass, glassU, fundoU, solU, fizzG,
    // o fundo entortado, uma chapa por pote, atrás da cabeça; usa a cor da água do próprio pote
    fundo(seed, L) { return new THREE.ShaderMaterial({ vertexShader: FUNDO_VS, fragmentShader: FUNDO_FS, side: THREE.BackSide, uniforms: { ...fundoU, uTint: L.uTint, uLight: L.uLight, uTime: time, uSeed: { value: seed } } }); },
    poca(seed, L) { const m = new THREE.ShaderMaterial({ vertexShader: FUNDO_VS, fragmentShader: POCA_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...solU, uCor: { value: C(0) }, uTint: L.uTint, uTime: time, uSeed: { value: seed }, uLim: { value: new THREE.Vector4(1, -0.39, 0.31, 0.7) } } }); m.color = m.uniforms.uCor.value; return m; },
    fizz(seed, glow, light) {
      return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: time, uSeed: { value: seed }, uGlow: glow, uLight: light },
        vertexShader: `attribute float aS; uniform float uTime, uSeed; varying float vA;
          void main() { float k = fract(position.y + uTime * (0.03 + aS * 0.05) + uSeed * 0.37); float a = position.x + uSeed + sin(uTime * 0.7 + position.x * 9.0) * 0.05; float r = position.z + sin(uTime * 1.3 + position.x * 5.0) * 0.003;
            vec4 mv = modelViewMatrix * vec4(sin(a) * r, mix(-0.295, 0.098, k), cos(a) * r, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((0.0022 + aS * 0.0052) * projectionMatrix[1][1] * 420.0 / -mv.z, 1.0, 14.0); vA = smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.94, k) * (0.35 + aS * 0.65); }`,
        fragmentShader: `precision highp float; uniform vec3 uGlow; uniform float uLight; varying float vA;
          void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard; float rim = smoothstep(0.55, 0.9, d) * smoothstep(1.0, 0.9, d), hi = smoothstep(0.45, 0.0, length(p - vec2(-0.35, -0.35)));
            gl_FragColor = vec4(mix(uGlow, vec3(1.0), 0.5) * uLight * (rim * 0.34 + hi * 0.5 + 0.05) * vA, 1.0); }` });
    },
    liquid(seed, flat) {
      return new THREE.ShaderMaterial({ vertexShader: WORLD_VS, fragmentShader: LIQUID_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
        uniforms: { uTint: { value: C(0x1fb39b) }, uGlow: { value: C(0x1fe8c4) }, uLight: { value: 1 }, uTime: time, uSeed: { value: seed }, uFlat: { value: flat ? 1 : 0 } } });
    },
    // A luz do pote também bate na cabeça, de baixo para cima. Quem está fora fica apagado e sem cor.
    // tint (opcional): troca a cor de pele ou de cabelo. Guarda o claro-escuro da textura e pinta com a cor escolhida.
    underlight(material, jar, shade, up, tint) {
      material.onBeforeCompile = (sh) => {
        sh.uniforms.uJar = jar; sh.uniforms.uShade = shade; sh.uniforms.uUpV = up; sh.uniforms.uTint = tint || NO_TINT;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uJar, uUpV; uniform vec2 uShade; uniform vec4 uTint;')
          .replace('#include <map_fragment>', '#include <map_fragment>\n  { float tl = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); vec3 tc = tl * uTint.rgb * (uTint.a > 1.5 ? 2.3 : 1.35); tc = tc / (1.0 + max(tc.r, max(tc.g, tc.b)) * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, tc, min(uTint.a, 1.0)); }')
          .replace('#include <opaque_fragment>', '#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n  { float forro = smoothstep(0.25, 0.9, dot(vColor.rgb, vec3(0.333))); outgoingLight = mix(diffuseColor.rgb * 0.35, outgoingLight, forro); }\n#endif\n  float under = clamp(dot(normal, -uUpV) * 0.5 + 0.5, 0.0, 1.0);\n  outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.3, 0.6, 0.1))), outgoingLight, uShade.y) * uShade.x + diffuseColor.rgb * uJar * (0.16 + 0.95 * pow(under, 1.5));\n  #include <opaque_fragment>');
      };
      material.customProgramCacheKey = () => 'brains-pote';
    },
  };
}

// ---------- letreiro de neon ----------
export function createNeon() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 300; const g = c.getContext('2d');
  // um cérebro de perfil, em traço contínuo, como se fosse um tubo de neon dobrado
  const brain = (x, y, s) => {
    const P = (a, b) => [x + a * s, y + b * s], Q = (a, b, c, d) => g.quadraticCurveTo(...P(a, b), ...P(c, d));
    g.beginPath(); g.moveTo(...P(-0.6, 0.05));
    Q(-0.66, -0.22, -0.44, -0.34); Q(-0.4, -0.56, -0.16, -0.5); Q(0.02, -0.66, 0.2, -0.5); Q(0.46, -0.54, 0.5, -0.3); Q(0.7, -0.2, 0.62, 0.02);
    Q(0.7, 0.22, 0.48, 0.3); Q(0.4, 0.42, 0.22, 0.34); g.lineTo(...P(0.17, 0.56)); g.lineTo(...P(0.03, 0.56)); Q(0.03, 0.4, -0.1, 0.34); Q(-0.36, 0.42, -0.5, 0.24); Q(-0.64, 0.18, -0.6, 0.05);
    g.moveTo(...P(-0.38, -0.12)); Q(-0.2, -0.3, -0.02, -0.14); Q(0.12, -0.02, 0.3, -0.16);
    g.moveTo(...P(-0.32, 0.13)); Q(-0.12, 0.0, 0.04, 0.12); Q(0.16, 0.22, 0.3, 0.1);
    g.moveTo(...P(0.02, -0.5)); Q(0.09, -0.36, 0.0, -0.27);
    g.moveTo(...P(0.42, -0.04)); Q(0.52, 0.06, 0.45, 0.18);
  };
  g.lineJoin = g.lineCap = 'round'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = '800 168px "Arial Rounded MT Bold", "Nunito", "Varela Round", "Segoe UI", system-ui, sans-serif';
  try { g.letterSpacing = '10px'; } catch (_) { /* navegador antigo */ }
  const word = 'brains', wide = g.measureText(word).width, x0 = (1024 - wide - 230) / 2 + 230;
  // letras em âmbar, da cor da sala; o cérebro continua rosado, num coral claro
  const draw = (lw, cer, let2, blur, alpha) => { g.globalAlpha = alpha; g.lineWidth = lw; g.shadowBlur = blur; g.strokeStyle = cer; g.shadowColor = '#ff5a4a'; brain(x0 - 132, 150, 176); g.stroke(); g.strokeStyle = let2; g.shadowColor = '#ff8a1e'; g.strokeText(word, x0, 158); };
  draw(20, '#ff5a4c', '#ff8a22', 46, 0.42); draw(11, '#ff7d6e', '#ffa53a', 22, 0.95); draw(4, '#ffe0d6', '#fff0cc', 0, 1);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const group = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2 * 300 / 1024), mat); group.add(sign);
  // chapa escura de cantos redondos atrás do tubo: a cidade é clara e o neon precisa de fundo para acender
  const pilula = (w, h) => { const s = new THREE.Shape(), r = h / 2, m = w / 2 - r; s.moveTo(-m, -r); s.lineTo(m, -r); s.absarc(m, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-m, r); s.absarc(-m, 0, r, Math.PI / 2, Math.PI * 1.5, false); return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 28 }); };
  const chapa = new THREE.Mesh(pilula(1.08, 0.29), new THREE.MeshStandardMaterial({ color: 0x1b1014, metalness: 0.2, roughness: 0.7 })), aro = new THREE.Mesh(pilula(1.105, 0.315), new THREE.MeshStandardMaterial({ color: 0x8f6e38, metalness: 1, roughness: 0.5 })); chapa.position.z = -0.026; aro.position.z = -0.036; chapa.castShadow = true; group.add(aro, chapa);
  const rod = new THREE.MeshStandardMaterial({ color: 0x10100f, metalness: 0.8, roughness: 0.4 });
  // as hastes saem de baixo do letreiro e vão presas na travessa da janela, lá atrás
  const hastes = [], cima = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const prende = (y, z) => { for (const r of hastes) { dir.set(0, y + 0.1, z + 0.01); const L = dir.length(); r.position.set(r.position.x, (y - 0.1) / 2, (z - 0.01) / 2); r.scale.y = L / 0.2; r.quaternion.setFromUnitVectors(cima, dir.divideScalar(L)); } };
  for (const x of [-0.42, 0.42]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), rod); r.position.set(x, -0.2, -0.01); group.add(r); hastes.push(r); }
  const light = new THREE.PointLight(0xffa04a, 0, 3.2, 1.6); light.position.set(0, -0.05, 0.35); group.add(light);
  let dipAt = 6000, level = 0, born = 0;
  return {
    group, light, prende,
    // De vez em quando o neon dá uma piscada, como todo neon.
    update(now, power, forca = 1) {
      if (!born) born = now;
      if (now > dipAt + 900) dipAt = now + 14000 + Math.random() * 30000;
      const d = now - dipAt, age = now - born;
      let flick = d > 0 && d < 900 ? (Math.sin(d / 23) > 0.2 && d < 260) || (d > 520 && d < 600) ? 0.25 : 1 : 1;
      if (age < 1700) flick = age < 500 ? 0 : (age < 620 || (age > 800 && age < 860) || (age > 1050 && age < 1160) || age > 1400) ? 1 : 0.06;      // liga piscando
      level += (power * flick - level) * 0.5;
      mat.color.setScalar(1.55 * level * (0.99 + 0.01 * Math.sin(now / 900))); light.intensity = 1.3 * level * forca * forca;
    },
  };
}

// ---------- plantas pendentes ----------
function leafTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 96, 0, 0); gr.addColorStop(0, '#2d6a3f'); gr.addColorStop(0.6, '#4d9a58'); gr.addColorStop(1, '#8fca7a');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 94); g.bezierCurveTo(-8, 78, -2, 26, 32, 2); g.bezierCurveTo(66, 26, 72, 78, 32, 94); g.fill();
  g.strokeStyle = 'rgba(220,255,200,.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(32, 94); g.lineTo(32, 8); g.stroke();
  g.lineWidth = 0.8; for (let i = 0; i < 5; i++) { const y = 78 - i * 14; g.beginPath(); g.moveTo(32, y); g.lineTo(32 - 17 + i * 2, y - 12); g.moveTo(32, y); g.lineTo(32 + 17 - i * 2, y - 12); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function createVines(seed) {
  const rnd = seeded(seed), tex = leafTex || (leafTex = leafTexture());
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, emissive: 0x1d4a24, emissiveMap: tex, emissiveIntensity: 0.5 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2a4a2a, roughness: 0.8 });
  const leafG = new THREE.PlaneGeometry(1, 1.5); leafG.translate(0, 0.75, 0);
  const group = new THREE.Group(), strands = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  // um vaso comprido, cheio de folhas, de onde descem os ramos
  const pot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.16), new THREE.MeshStandardMaterial({ color: 0x1a1c1b, roughness: 0.5, metalness: 0.5 })); pot.position.y = 0.035; pot.castShadow = true; group.add(pot);
  const bush = new THREE.InstancedMesh(leafG, mat, 46);
  for (let i = 0; i < 46; i++) { const s = 0.05 + rnd() * 0.05; e.set((rnd() - 0.5) * 1.6, rnd() * 6.3, (rnd() - 0.5) * 2.2); q.setFromEuler(e); m4.compose(p.set((rnd() - 0.5) * 0.28, 0.06 + rnd() * 0.03, (rnd() - 0.5) * 0.14), q, sc.set(s, s, s)); bush.setMatrixAt(i, m4); bush.setColorAt(i, col.setHSL(0.3 + rnd() * 0.07, 0.5 + rnd() * 0.25, 0.42 + rnd() * 0.22)); }
  bush.frustumCulled = false; group.add(bush);
  for (let k = 0; k < 6; k++) {
    const len = 0.35 + rnd() * rnd() * 1.25, x0 = (rnd() - 0.5) * 0.26, z0 = 0.06 + rnd() * 0.05, bend = (rnd() - 0.5) * 0.12, n = Math.round(len / 0.042);
    const strand = new THREE.Group(); strand.position.set(x0, 0.05, z0);
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(bend * t * t + Math.sin(t * 5 + k) * 0.012, -len * t, Math.sin(t * 3 + k * 2) * 0.012)); }
    const curve = new THREE.CatmullRomCurve3(pts); strand.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0028, 5), stemMat));
    const leaves = new THREE.InstancedMesh(leafG, mat, n);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, s = (0.036 + rnd() * 0.03) * (1 - t * 0.35), side = i % 2 ? 1 : -1; curve.getPoint(t, p);
      e.set((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 1.2, side * (1.9 + rnd() * 0.7)); q.setFromEuler(e); m4.compose(p, q, sc.set(s, s, s)); leaves.setMatrixAt(i, m4);
      leaves.setColorAt(i, col.setHSL(0.29 + rnd() * 0.08, 0.5 + rnd() * 0.25, 0.4 + rnd() * 0.24 - t * 0.05));
    }
    leaves.frustumCulled = false; strand.add(leaves); strand.userData = { phase: rnd() * 6, amp: 0.02 + len * 0.02 };
    group.add(strand); strands.push(strand);
  }
  return { group, update(t) { for (const s of strands) { s.rotation.z = Math.sin(t * 0.55 + s.userData.phase) * s.userData.amp; s.rotation.x = Math.sin(t * 0.4 + s.userData.phase * 2) * s.userData.amp * 0.6; } } };
}
let leafTex = null;

// ---------- poeira no ar ----------
export function createMotes() {
  const N = 110, pos = new Float32Array(N * 3), seedA = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 2; pos[i * 3 + 1] = (Math.random() - 0.5) * 2; pos[i * 3 + 2] = Math.random(); seedA[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
  const u = { uTime: { value: 0 }, uBox: { value: new THREE.Vector3(3, 2, 1.6) }, uColor: { value: C(0xfff2d8) }, uSize: { value: 14 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`attribute float aSeed; uniform float uTime, uSize; uniform vec3 uBox; varying float vA;
      void main() { vec3 p = position * vec3(uBox.x, uBox.y, uBox.z) + vec3(0.0, 0.0, 0.25);
        p.x += sin(uTime * (0.05 + aSeed * 0.08) + aSeed * 50.0) * 0.18; p.y = (fract(position.y * 0.5 + 0.5 + uTime * (0.004 + aSeed * 0.006)) - 0.5) * 2.0 * uBox.y; p.z += cos(uTime * 0.07 + aSeed * 30.0) * 0.1;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * (0.4 + aSeed) / max(0.6, -mv.z);
        vA = (0.35 + 0.65 * sin(uTime * (0.3 + aSeed) + aSeed * 90.0)) * smoothstep(0.35, 1.2, -mv.z); }`,
    fragmentShader: /* glsl */`precision highp float; uniform vec3 uColor; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor * smoothstep(0.5, 0.0, d) * vA * 0.5, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  points.frustumCulled = false;
  return { points, u };
}

// ---------- personalização da cabeça ----------
// O visual de cada pessoa viaja como um texto curto: a cabeça de base e, depois de "~", uma letra e um número por opção
// (por exemplo "piloto~s3~c5~e1~t3~w1"). Só números de uma lista fechada: nada do que chega de outro aparelho vira cor ou forma livre.
export const LOOKS = {
  s: { nome: 'Pele', itens: [['Natural', null], ['Bronze', '#c98a5e'], ['Verde', '#6fd36a'], ['Azul', '#5aa9ff'], ['Roxo', '#a878ff'], ['Cinza', '#9aa3a0'], ['Vermelho', '#ff5a4a'], ['Dourado', '#f2c94c']] },
  c: { nome: 'Cabelo', itens: [['Natural', null], ['Preto', '#26262c'], ['Loiro', '#e8c56a'], ['Ruivo', '#d2572c'], ['Branco', '#f2f2ee'], ['Rosa', '#ff6ab8'], ['Azul', '#4a8dff'], ['Verde', '#4fd18b'], ['Roxo', '#9a5cff']] },
  e: { nome: 'Nos olhos', itens: [['Nada'], ['Óculos'], ['Escuros'], ['Monóculo']] },
  t: { nome: 'No topo', itens: [['Nada'], ['Cartola'], ['Coroa'], ['Fone'], ['Chifres'], ['Auréola'], ['Gorro']] },
  f: { nome: 'No rosto', itens: [['Nada'], ['Bigode'], ['Nariz de palhaço']] },
};
export function parseLook(str, cast) {
  const parts = String(str || '').slice(0, 64).split('~'), o = { base: cast[parts[0]] ? parts[0] : 'capita' };
  for (const k in LOOKS) o[k] = 0;
  for (const p of parts.slice(1, 8)) { const m = /^([scetf])(\d{1,2})$/.exec(p); if (m && Number(m[2]) < LOOKS[m[1]].itens.length) o[m[1]] = Number(m[2]); }
  return o;
}
export function makeLook(o) { let s = o.base; for (const k in LOOKS) if (o[k]) s += '~' + k + o[k]; return s; }

// Acessórios: montados na hora, medidos pelo rosto de cada cabeça (olhos, orelhas, nariz, topo).
export function buildExtras(look, A, hairColor) {
  const g = new THREE.Group(), std = (o) => new THREE.MeshStandardMaterial(o);
  const gold = std({ color: 0xe2b64c, metalness: 1, roughness: 0.25 }), black = std({ color: 0x121214, metalness: 0.3, roughness: 0.45 }), red = std({ color: 0xc8221c, roughness: 0.35 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(A.cx + x, y, z); m.castShadow = true; g.add(m); return m; };
  const rod = (mat, a, b, r) => { const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat); m.position.copy(a).addScaledVector(d, 0.5); m.position.x += A.cx; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), ez = A.eyeZ + 0.012, R = A.eyeR * 1.55;
  const temples = (mat, w) => { for (const s of [-1, 1]) rod(mat, V(s * (A.eyeX + w), A.eyeY, ez), V(s * (A.earX + 0.004), A.eyeY + 0.004, A.cz - 0.005), 0.0016); };
  if (look.e === 1) {                                                       // óculos redondos
    for (const s of [-1, 1]) { add(new THREE.TorusGeometry(R, 0.0022, 8, 28), gold, s * A.eyeX, A.eyeY, ez); const l = add(new THREE.CircleGeometry(R, 24), new THREE.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.05, depthWrite: false, roughness: 0.2, metalness: 0 }), s * A.eyeX, A.eyeY, ez); l.castShadow = false; }
    rod(gold, V(-A.eyeX + R, A.eyeY + 0.003, ez), V(A.eyeX - R, A.eyeY + 0.003, ez), 0.0018); temples(gold, R);
  } else if (look.e === 2) {                                                // óculos escuros
    const lens = std({ color: 0x050506, metalness: 0.9, roughness: 0.08 });
    for (const s of [-1, 1]) { const l = add(new THREE.CylinderGeometry(R * 0.82, R * 0.74, 0.004, 6), lens, s * A.eyeX, A.eyeY - 0.002, ez); l.rotation.x = Math.PI / 2; l.rotation.y = Math.PI / 6; l.scale.x = 1.22; }
    add(new THREE.BoxGeometry(A.eyeX * 2 + R * 1.7, 0.005, 0.005), black, 0, A.eyeY + R * 0.6, ez); temples(black, R * 0.9);
  } else if (look.e === 3) {                                                // monóculo com correntinha
    add(new THREE.TorusGeometry(R * 1.08, 0.0026, 8, 28), gold, A.eyeX, A.eyeY, ez);
    const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V(A.cx + A.eyeX + R + t * 0.03, A.eyeY - R * 0.6 - Math.sin(t * Math.PI * 0.5) * 0.1, ez - t * 0.03)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0009, 4), gold));
  }
  // chapéus: a aba assenta no contorno medido da cabeça, e o chapéu estica para caber
  const Q = A.ring, fit = (grp, r, up, rx, rz) => { grp.position.set(Q.x, Q.y + up, Q.z); grp.scale.set(Q.rx / r * 1.03, (Q.rx + Q.rz) / 2 / r, Q.rz / r * 1.03); grp.rotation.set(rx, 0, rz); };
  if (look.t === 1) {                                                       // cartola
    const hat = new THREE.Group(); fit(hat, 0.072, 0.004, -0.07, 0.06); g.add(hat);
    const m = (geo, mat, y) => { const k = new THREE.Mesh(geo, mat); k.position.y = y; k.castShadow = true; hat.add(k); };
    m(new THREE.CylinderGeometry(0.118, 0.118, 0.007, 36), black, 0); m(new THREE.CylinderGeometry(0.078, 0.072, 0.13, 36), black, 0.068); m(new THREE.CylinderGeometry(0.0745, 0.0738, 0.022, 36), red, 0.017);
  } else if (look.t === 2) {                                                // coroa
    const cr = new THREE.Group(); fit(cr, 0.072, 0.002, -0.05, -0.05); g.add(cr);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.072, 0.03, 32, 1, true), gold); band.material.side = THREE.DoubleSide; band.position.y = 0.015; cr.add(band);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 4), gold); sp.position.set(Math.sin(a) * 0.075, 0.05, Math.cos(a) * 0.075); cr.add(sp);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), std({ color: i % 2 ? 0x24c9ff : 0xff3a6a, roughness: 0.1, metalness: 0.4, emissive: i % 2 ? 0x0a4a66 : 0x66101f })); gem.position.set(Math.sin(a) * 0.077, 0.016, Math.cos(a) * 0.077); cr.add(gem); }
  } else if (look.t === 3) {                                                // fone com microfone
    const earY = A.eyeY - 0.008, rx = A.earX + 0.014, ry = A.top + 0.014 - earY;
    const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.007 / rx, 8, 40, Math.PI), black); band.scale.set(rx, ry, rx); band.position.set(A.cx, earY, A.cz - 0.012); g.add(band);
    for (const s of [-1, 1]) { const cup = add(new THREE.CylinderGeometry(0.034, 0.03, 0.026, 24), black, s * (rx + 0.002), earY - 0.004, A.cz - 0.012); cup.rotation.z = Math.PI / 2; const pad = add(new THREE.TorusGeometry(0.026, 0.008, 8, 20), std({ color: 0x2a2a2e, roughness: 0.9 }), s * (rx - 0.01), earY - 0.004, A.cz - 0.012); pad.rotation.y = Math.PI / 2; }
    rod(black, V(-rx, earY - 0.02, A.cz), V(-A.eyeX - 0.012, A.noseY - 0.05, A.noseZ - 0.018), 0.0022); add(new THREE.SphereGeometry(0.008, 10, 8), std({ color: 0x222226, roughness: 1 }), -A.eyeX - 0.012, A.noseY - 0.05, A.noseZ - 0.018);
  } else if (look.t === 4) {                                                // chifres
    for (const s of [-1, 1]) { const pts = [V(0, 0, 0), V(s * 0.012, 0.03, 0.002), V(s * 0.034, 0.05, 0.006), V(s * 0.05, 0.078, 0.004)]; const h = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.012, 8), red);
      const pr = h.geometry.attributes.position, ring = 9; for (let i = 0; i < pr.count; i++) { const k = 1 - Math.floor(i / ring) / 12 * 0.86, c = pts[0].clone().lerp(pts[3], Math.floor(i / ring) / 12); pr.setXYZ(i, c.x + (pr.getX(i) - c.x) * k, pr.getY(i), c.z + (pr.getZ(i) - c.z) * k); }
      h.geometry.computeVertexNormals(); h.position.set(A.cx + s * 0.05, A.top - 0.03, A.cz + 0.02); h.castShadow = true; g.add(h); }
  } else if (look.t === 5) {                                                // auréola
    const halo = add(new THREE.TorusGeometry(0.07, 0.006, 10, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.6), toneMapped: false }), 0, A.top + 0.045, A.cz - 0.005); halo.rotation.x = Math.PI / 2 - 0.18; halo.castShadow = false;
  }
  else if (look.t === 6) {                                                  // gorro vermelho com pompom
    const hat = new THREE.Group(); fit(hat, 0.074, 0.002, -0.08, 0.04); g.add(hat);
    const white = std({ color: 0xf4f1ea, roughness: 1 }), felt = std({ color: 0xc41f1f, roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.079, 0.017, 10, 36), white); brim.rotation.x = Math.PI / 2; brim.castShadow = true; hat.add(brim);
    const pts = [V(0, 0, 0), V(0.004, 0.06, -0.004), V(0.03, 0.115, -0.01), V(0.075, 0.125, -0.012), V(0.108, 0.085, -0.012)], curve = new THREE.CatmullRomCurve3(pts);
    const cone = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.078, 14), felt), pr = cone.geometry.attributes.position;
    for (let i = 0; i < pr.count; i++) { const t = Math.floor(i / 15) / 20, k = 1 - t * 0.86, cpt = curve.getPoint(t); pr.setXYZ(i, cpt.x + (pr.getX(i) - cpt.x) * k, cpt.y + (pr.getY(i) - cpt.y) * k, cpt.z + (pr.getZ(i) - cpt.z) * k); }
    cone.geometry.computeVertexNormals(); cone.castShadow = true; hat.add(cone);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), white); pom.position.copy(pts[4]); hat.add(pom);
  }
  if (look.f === 1) {                                                       // bigode de guidão, da cor do cabelo
    const mat = std({ color: hairColor || 0x2a1a10, roughness: 0.8 });
    for (const s of [-1, 1]) { const pts = [V(0, 0, 0), V(s * 0.014, -0.004, -0.002), V(s * 0.028, -0.002, -0.008), V(s * 0.037, 0.008, -0.014)]; const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0052, 7), mat);
      const pr = m.geometry.attributes.position; for (let i = 0; i < pr.count; i++) { const t = Math.floor(i / 8) / 12, k = 1 - t * 0.8, c = new THREE.CatmullRomCurve3(pts).getPoint(t); pr.setXYZ(i, c.x + (pr.getX(i) - c.x) * k, c.y + (pr.getY(i) - c.y) * k, c.z + (pr.getZ(i) - c.z) * k); }
      m.geometry.computeVertexNormals(); m.position.set(A.cx, A.noseY - 0.019, A.noseZ - 0.013); m.userData.curva = new THREE.CatmullRomCurve3(pts); m.userData.lado = s; g.add(m); }
  } else if (look.f === 2) add(new THREE.SphereGeometry(0.017, 20, 14), std({ color: 0xe0201a, roughness: 0.18, metalness: 0.1 }), 0, A.noseY, A.noseZ + 0.004);   // nariz de palhaço
  return g;
}

// ---------- lâmpada pendente ----------
export function createLamp(seed) {
  const group = new THREE.Group(), swing = new THREE.Group(); swing.position.y = 2.2; group.add(swing);
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d0f0e, roughness: 0.6, metalness: 0.4 }), brassM = new THREE.MeshStandardMaterial({ color: 0xb8924e, metalness: 1, roughness: 0.3 });
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 2.2, 5), dark); cord.position.y = -1.1; swing.add(cord);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.05, 14), brassM); socket.position.y = -2.2 + 0.068; swing.add(socket);
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.7), toneMapped: false });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xff9a3c, emissiveIntensity: 0.5, transparent: true, opacity: 0.34, roughness: 0.05, metalness: 0.2, depthWrite: false })); bulb.position.y = -2.2; bulb.scale.y = 1.25; swing.add(bulb);
  const fil = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 10), glowMat); fil.position.y = -2.2; fil.scale.y = 1.5; swing.add(fil);          // o miolo aceso
  const light = new THREE.PointLight(0xffb468, 0.9, 2.4, 1.7); light.position.y = -2.2; swing.add(light);
  return { group, update(t, power) { swing.rotation.z = Math.sin(t * 0.5 + seed * 2.1) * 0.018; swing.rotation.x = Math.sin(t * 0.37 + seed) * 0.012; const p = power * (0.96 + 0.04 * Math.sin(t * 13 + seed)); glowMat.color.setRGB(2.6 * p, 1.6 * p, 0.7 * p); light.intensity = 0.9 * p; } };
}

// ---------- pisca-pisca de Natal ----------
export function createXmas() {
  const N = 34, group = new THREE.Group(), COL = [[2.4, 0.25, 0.2], [0.25, 2.2, 0.5], [2.4, 1.6, 0.3], [0.3, 0.8, 2.6], [2.2, 0.4, 1.6]];
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), N), m4 = new THREE.Matrix4(), col = new THREE.Color(), pts = [];
  for (let i = 0; i < N; i++) { const u = (i + 0.5) / N * 2 - 1, y = -0.035 * Math.abs(Math.sin((i + 0.5) / N * Math.PI * 5)); pts.push(new THREE.Vector3(u * 0.98, y + 0.014, 0)); m4.makeTranslation(u * 0.98, y, 0); mesh.setMatrixAt(i, m4); mesh.setColorAt(i, col.setRGB(1, 1, 1)); }
  mesh.frustumCulled = false; group.add(mesh);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0016, 4), new THREE.MeshStandardMaterial({ color: 0x0c140f, roughness: 0.8 })));
  // as bolinhas ficam achatadas quando o fio é esticado para a largura do móvel; cada uma desfaz esse esticão
  return { group, update(t) {
    const sx = group.scale.x || 1;
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N * 2 - 1, y = -0.035 * Math.abs(Math.sin((i + 0.5) / N * Math.PI * 5)); m4.makeScale(1 / sx, 1, 1).setPosition(u * 0.98, y, 0); mesh.setMatrixAt(i, m4);
      const c = COL[i % COL.length], k = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.1 + (i % 4) * 0.35) + i * 1.7), 2); mesh.setColorAt(i, col.setRGB(c[0] * k, c[1] * k, c[2] * k));
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  } };
}
