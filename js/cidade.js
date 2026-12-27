// A cidade atrás do vidro: uma metrópole art déco vertical, desenho original, modelada em 3D e iluminada fora daqui.
// Para o app sobra pouco: uma imagem com a luz do dia, uma com as luzes acesas e uma com a distância e a altura de cada
// ponto. Com as três, este módulo mistura a hora, põe a neblina entre os prédios (ela anda), dá uma paralaxe leve e faz
// passar o trânsito, que some atrás das torres porque conhece a distância delas. São duas chamadas de desenho ao todo.
import * as THREE from '../vendor/three.module.js';

const ASP = 2560 / 1070, TAN = Math.tan(31 * Math.PI / 180), DESVIO = 0.075, OLHO = 60, Y0 = 400, Y1 = 9000, Z0 = -420, Z1 = 1500;
const COMUM = `
uniform sampler2D tDados; uniform vec4 uCorte; uniform vec3 uNevoa; uniform float uT, uDens;
float dist(vec2 u) { return ${Y0.toFixed(1)} * pow(${(Y1 / Y0).toFixed(4)}, texture2D(tDados, u).r); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float nevoa(float d, float z, vec2 u) {
  float n = ruido(vec2(u.x * 5. + uT * .012, u.y * 9. - uT * .004)) * .6 + ruido(vec2(u.x * 13. - uT * .02, u.y * 21.)) * .4;
  float f = 1. - exp(-max(d - 300., 0.) / uDens * (.8 + .4 * n)); float b = 1. - exp(-max(-30. - z + n * 90., 0.) / 130.); return clamp(max(f, b), 0., .975);
}`;

export function criaCidade() {
  const g = new THREE.Group(), leve = window.matchMedia && matchMedia('(pointer: coarse)').matches, carrega = new THREE.TextureLoader(), U = {
    tDados: { value: null }, tDia: { value: null }, tNoite: { value: null }, uCorte: { value: new THREE.Vector4(0, 0, 1, 1) }, uNevoa: { value: new THREE.Color() }, uAlto: { value: new THREE.Color() }, uBaixo: { value: new THREE.Color() }, uSol: { value: new THREE.Color() }, uLuzes: { value: 0.5 }, uT: { value: 0 }, uDens: { value: 1250 }, uPar: { value: new THREE.Vector2() }, uPronta: { value: 0 }, uEstrelas: { value: 0 } };
  let faltam = 3; const pega = (nome, srgb, k) => carrega.load(new URL('../cidade/' + nome + '.webp?v=1', import.meta.url).href, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.premultiplyAlpha = false; if (srgb) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; } else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } U[k].value = t; faltam--; });
  const p = leve ? '-leve' : ''; pega('dia' + p, true, 'tDia'); pega('noite' + p, true, 'tNoite'); pega('dados', false, 'tDados');
  const quadro = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: COMUM + `
uniform sampler2D tDia, tNoite; uniform vec3 uAlto, uBaixo, uSol; uniform float uLuzes, uPronta, uEstrelas; uniform vec2 uPar; varying vec2 vU;
void main() {
  vec2 u = uCorte.xy + vU * uCorte.zw, d0 = texture2D(tDados, u).rg; u += uPar * (1. - d0.r) * .5;
  vec4 dia = texture2D(tDia, u, .9); vec3 n = texture2D(tNoite, u, .9).rgb; n = n / (1.02 - min(n, vec3(1.))); n = n / (1. + n * .42);
  float d = dist(u), z = mix(${Z0.toFixed(1)}, ${Z1.toFixed(1)}, texture2D(tDados, u).g), a = dia.a * uPronta;
  float pisca = .82 + .36 * ruido(floor(u * vec2(520., 230.)) + floor(uT * .12 + h21(floor(u * vec2(520., 230.))) * 9.));
  vec3 ceu = mix(uBaixo, uAlto, pow(clamp((u.y - .18) / .8, 0., 1.), .75));
  vec2 e = u * vec2(260., 110.); float s = h21(floor(e)); ceu += uEstrelas * step(.988, s) * smoothstep(.35, .0, length(fract(e) - .5)) * (.35 + .65 * h21(floor(e) + 7.)) * smoothstep(.5, .95, u.y);
  vec3 c = dia.rgb * uSol + n * uLuzes * pisca; c = mix(c, uNevoa, nevoa(d, z, u)); c = mix(ceu, c, a);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}` })); quadro.position.z = -0.03; quadro.renderOrder = -8; g.add(quadro);

  // trânsito: faixas empilhadas ao longo da avenida (farol de quem vem, lanterna de quem vai) e nas transversais
  const N = leve ? 70 : 150, geo = new THREE.InstancedBufferGeometry(); geo.index = quadro.geometry.index; geo.setAttribute('position', quadro.geometry.attributes.position); geo.setAttribute('uv', quadro.geometry.attributes.uv); geo.instanceCount = N;
  const de = new Float32Array(N * 3), ate = new Float32Array(N * 3), jeito = new Float32Array(N * 3), cor = new Float32Array(N * 3); let s = 97; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const NIVEL = [-20, 70, 135, 205], CRUZA = [[432, 104], [452, 158], [644, 178], [876, 236], [992, 150], [1340, 330], [1560, 270], [2020, 420]];
  for (let i = 0; i < N; i++) {
    if (r() < 0.62) { const vem = r() < 0.5, x = (vem ? -1 : 1) * (14 + Math.floor(r() * 3) * 12 + r() * 2), z = NIVEL[Math.floor(r() * 4)] + r() * 3, a = [x, 5200, z + 25], b = [x, 470, z]; de.set(vem ? a : b, i * 3); ate.set(vem ? b : a, i * 3); jeito.set([r(), 1 / (52 + r() * 26), 0], i * 3); cor.set(vem ? [1.5, 1.25, 0.85] : [1.5, 0.22, 0.14], i * 3); }
    else { const [y, z] = CRUZA[Math.floor(r() * CRUZA.length)], lado = r() < 0.5 ? 1 : -1, L = y * 0.72, zz = z + (lado > 0 ? 5 : -5) + r() * 2; de.set([-L * lado, y, zz], i * 3); ate.set([L * lado, y, zz], i * 3); jeito.set([r(), 1 / (30 + y * 0.022 + r() * 14), lado], i * 3); cor.set(r() < 0.5 ? [1.4, 1.05, 0.6] : r() < 0.5 ? [0.55, 1.3, 1.25] : [1.4, 0.4, 0.3], i * 3); }
  }
  geo.setAttribute('de', new THREE.InstancedBufferAttribute(de, 3)); geo.setAttribute('ate', new THREE.InstancedBufferAttribute(ate, 3)); geo.setAttribute('jeito', new THREE.InstancedBufferAttribute(jeito, 3)); geo.setAttribute('cor', new THREE.InstancedBufferAttribute(cor, 3));
  const carros = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: Object.assign({ uCarro: { value: 1 } }, U), toneMapped: false, transparent: true, depthWrite: false, vertexShader: `
uniform vec4 uCorte; uniform float uT; attribute vec3 de, ate, jeito, cor; varying vec2 vQ, vI, vP; varying vec3 vC; varying float vD, vZ, vF, vL;
void main() {
  float k = fract(uT * jeito.y + jeito.x); vec3 w = mix(de, ate, k); w.z += sin(uT * .5 + jeito.x * 40.) * 1.2; float t = ${TAN.toFixed(5)};
  vec2 i = vec2(.5 + .5 * w.x / (w.y * t), .5 + ((w.z - ${OLHO.toFixed(1)}) / (w.y * t) * .5 - ${DESVIO}) * ${ASP.toFixed(4)});
  vec2 tam = vec2(jeito.z == 0. ? 9. : 13., 6.) * vec2(1., ${ASP.toFixed(4)}) / (2. * w.y * t); tam = max(tam, vec2(.0016, .0016 * ${ASP.toFixed(4)}));
  vI = i; vQ = uv * 2. - 1.; vL = jeito.z; vC = cor; vD = w.y; vZ = w.z; vF = smoothstep(0., .06, k) * smoothstep(1., .94, k);
  vP = (i + position.xy * tam - uCorte.xy) / uCorte.zw; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP - .5, 0., 1.);
}`, fragmentShader: COMUM + `
uniform float uCarro, uPronta; varying vec2 vQ, vI, vP; varying vec3 vC; varying float vD, vZ, vF, vL;
void main() {
  if (vP.x < 0. || vP.x > 1. || vP.y < 0. || vP.y > 1. || dist(vI) < vD - 14.) discard;
  float b = vL == 0. ? exp(-dot(vQ, vQ) * 4.5) : exp(-(vQ.y * vQ.y * 9. + pow(max(0., vL * vQ.x < .55 ? (.55 - vL * vQ.x) * 1.1 : (vL * vQ.x - .55) * 5.), 2.) * 2.));
  gl_FragColor = vec4(vC, b * vF * uCarro * uPronta * (1. - nevoa(vD, vZ, vI) * .8));
  #include <colorspace_fragment>
}` })); carros.position.z = -0.027; carros.renderOrder = -7; carros.frustumCulled = false; g.add(carros);

  // a cor de cada hora: [céu alto, céu baixo, neblina, sol, luzes acesas]
  const HORA = [[[0.008, 0.011, 0.045], [0.12, 0.042, 0.085], [0.098, 0.040, 0.060], [0.013, 0.016, 0.034], 0.30], [[0.075, 0.062, 0.20], [0.60, 0.235, 0.15], [0.43, 0.175, 0.145], [0.32, 0.165, 0.13], 0.24], [[0.10, 0.22, 0.38], [0.44, 0.40, 0.34], [0.36, 0.335, 0.295], [0.44, 0.41, 0.385], 0.03]];
  const mist = (a, b, k) => a + (b - a) * k; let W = 1, H = 1, px = 0;
  return {
    g,
    medida(larg, alto) {
      W = larg; H = alto; quadro.scale.set(W, H, 1); carros.scale.set(W, H, 1);
      // cobre a janela inteira sem esticar; o ponto de fuga fica no meio, atrás do sofá
      const q = W / H; let cw = 0.985, ch = cw * ASP / q; if (ch > 0.985) { ch = 0.985; cw = ch * q / ASP; } U.uCorte.value.set((1 - cw) / 2, Math.max(0.0075, Math.min(0.9925 - ch, 0.42 - ch * 0.42)), cw, ch);
    },
    anda(t, dt, dia, olho) {
      const i = dia < 0.5 ? 0 : 1, k = dia < 0.5 ? dia * 2 : dia * 2 - 1, a = HORA[i], b = HORA[i + 1], poe = (u, j) => u.value.setRGB(mist(a[j][0], b[j][0], k), mist(a[j][1], b[j][1], k), mist(a[j][2], b[j][2], k)); poe(U.uAlto, 0); poe(U.uBaixo, 1); poe(U.uNevoa, 2); poe(U.uSol, 3); U.uLuzes.value = mist(a[4], b[4], k); U.uEstrelas.value = Math.max(0, 0.5 - dia * 1.4);
      U.uDens.value = 1250 + 500 * dia; U.uT.value = t; px += (Math.max(-1, Math.min(1, olho || 0)) - px) * Math.min(1, dt * 3); U.uPar.value.set(px * 0.012, 0); carros.material.uniforms.uCarro.value = 0.75 - 0.3 * dia;
      if (!faltam && U.uPronta.value < 1) U.uPronta.value = Math.min(1, U.uPronta.value + dt * 0.9); quadro.visible = true; carros.visible = !faltam;
    },
  };
}
