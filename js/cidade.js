// A cidade atrás do vidro: uma metrópole vertical de dia claro, desenho original, com torres art déco coloridas e gastas,
// módulos presos nas fachadas e pontes sobre a avenida. Foi modelada em 3D e iluminada fora daqui (Blender/Cycles).
// Para o app sobra pouco: uma imagem com a luz do dia e outra com a distância e a altura de cada ponto. Com as duas, este
// módulo dá a cor da hora, põe a neblina entre os prédios (ela anda), faz uma paralaxe leve e passa o trânsito, que some
// atrás das torres porque conhece a distância delas. São duas chamadas de desenho ao todo.
// Há uma imagem para cada clima (clima.js): fim de tarde, manhã nublada e noite, cada uma iluminada de verdade lá no Blender.
import * as THREE from '../vendor/three.module.js';
import { FINO } from './materia.js?v=0.55.0';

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
    tDados: { value: null }, tDia: { value: null }, uCorte: { value: new THREE.Vector4(0, 0, 1, 1) }, uNevoa: { value: new THREE.Color() }, uAlto: { value: new THREE.Color() }, uBaixo: { value: new THREE.Color() }, uSol: { value: new THREE.Color() }, uT: { value: 0 }, uDens: { value: 1050 }, uPar: { value: new THREE.Vector2() }, uPronta: { value: 0 } , uForca: { value: 1 }, tCarro: { value: null }, uCarro: { value: 1 }, uFoco: { value: 0.0008 }, uFino: FINO };
  const pega = (nome, srgb, pronto) => carrega.load(new URL('../cidade/' + nome + '.webp?v=4', import.meta.url).href, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.premultiplyAlpha = false; if (srgb) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; } else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } pronto(t); });
  let faltam = 2; pega('dados', false, (t) => { U.tDados.value = t; faltam--; }); pega('carros', true, (t) => { U.tCarro.value = t; faltam--; });
  // a cidade é uma imagem por clima, e só a do clima escolhido é baixada; na troca a neblina fecha, a imagem muda e ela abre
  let quer = '', tem = '', nova = null; const veste = (nome) => { if (nome === quer) return; quer = nome; if (nova) { nova.dispose(); nova = null; } if (nome === tem) return; pega(nome + (leve ? '-leve' : ''), true, (t) => { if (quer === nome && tem !== nome) nova = t; else t.dispose(); }); };
  const quadro = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: COMUM + `
uniform sampler2D tDia; uniform vec3 uAlto, uBaixo, uSol; uniform float uPronta, uForca, uFoco, uFino; uniform vec2 uPar; varying vec2 vU;
void main() {
  vec2 u = uCorte.xy + vU * uCorte.zw, d0 = texture2D(tDados, u).rg; u += uPar * (1. - d0.r) * .5;
  
  // a cidade está longe e a câmera foca nos potes: desfoque de lente, em disco, tirado de dez pontos
  vec4 dia = vec4(0.); float pontos = uFino < 1.5 ? 5. : 10., vies = clamp(log2(uFoco * 2560. / (uFino < 1.5 ? 2.2 : 3.2)), 0., 3.); if (uFino < .5) dia = texture2D(tDia, u, clamp(log2(uFoco * 2560. / 1.5), 0., 4.)); else { for (int i = 0; i < 10; i++) { if (float(i) >= pontos) break; float k = float(i), an = k * 2.39996, ra = sqrt((k + .5) / pontos) * uFoco; dia += texture2D(tDia, u + vec2(cos(an), sin(an) * ${ASP.toFixed(3)}) * ra, vies); } dia /= pontos; } 
  // a distância tem metade do detalhe da imagem: a média em volta tira o serrilhado das pontes e torres na neblina
  vec2 e = vec2(1.6 / 1280., 1.6 / 535.); float dr = texture2D(tDados, u).r * .2 + (texture2D(tDados, u + e * vec2(.5, 1.)).r + texture2D(tDados, u + e * vec2(-1., .5)).r + texture2D(tDados, u + e * vec2(-.5, -1.)).r + texture2D(tDados, u + e * vec2(1., -.5)).r) * .2;
  float d = ${Y0.toFixed(1)} * pow(${(Y1 / Y0).toFixed(4)}, dr), z = mix(${Z0.toFixed(1)}, ${Z1.toFixed(1)}, texture2D(tDados, u).g), a = dia.a * uPronta;
  float nuvem = ruido(vec2(u.x * 4. + uT * .004, u.y * 11.)) * .6 + ruido(vec2(u.x * 11. - uT * .006, u.y * 26.)) * .4;
  vec3 ceu = mix(uBaixo, uAlto, pow(clamp((u.y - .30) / .75, 0., 1.), .8)); ceu = mix(ceu, uBaixo * 1.12, smoothstep(.45, .85, nuvem) * .45);
  ceu = mix(uNevoa, ceu, smoothstep(.30, .42, u.y));      // embaixo do horizonte não há céu: é o fim da avenida, na neblina
  vec3 c = dia.rgb * uSol; c = mix(c, uNevoa, nevoa(d, z, u)); c = mix(ceu, c, a) * uForca;
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}` })); quadro.position.z = -0.03; quadro.renderOrder = -8; g.add(quadro);

  // trânsito: faixas empilhadas ao longo da avenida (farol de quem vem, lanterna de quem vai) e nas transversais
  const N = leve ? 60 : 125, geo = new THREE.InstancedBufferGeometry(); geo.index = quadro.geometry.index; geo.setAttribute('position', quadro.geometry.attributes.position); geo.setAttribute('uv', quadro.geometry.attributes.uv); geo.instanceCount = N;
  const de = new Float32Array(N * 3), ate = new Float32Array(N * 3), jeito = new Float32Array(N * 3), tipo = new Float32Array(N); let s = 97; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const PERTO = [[250, 88], [300, 112]], TIPOS = [0, 0, 0, 1, 2, 2, 3, 4, 5, 6, 7];      // modelos da folha de carros: táxi, sedãs, cupês, furgão, ônibus
  const NIVEL = [-20, 70, 135, 205], CRUZA = [[432, 104], [452, 158], [644, 178], [876, 236], [992, 150], [1340, 330], [1560, 270], [2020, 420]];
  for (let i = 0; i < N; i++) {
    if (r() < 0.62) { const vem = r() < 0.5, x = (vem ? -1 : 1) * (14 + Math.floor(r() * 3) * 12 + r() * 2), z = NIVEL[Math.floor(r() * 4)] + r() * 3, a = [x, 5200, z + 25], b = [x, 470, z]; de.set(vem ? a : b, i * 3); ate.set(vem ? b : a, i * 3); jeito.set([r(), 1 / (52 + r() * 26), vem ? 0.5 : -0.5], i * 3); tipo[i] = TIPOS[Math.floor(r() * TIPOS.length)]; }
    else { const [y, z] = r() < 0.07 ? PERTO[Math.floor(r() * 2)] : CRUZA[Math.floor(r() * CRUZA.length)], lado = r() < 0.5 ? 1 : -1, L = y * 0.72, zz = z + (lado > 0 ? 5 : -5) + r() * 2; de.set([-L * lado, y, zz], i * 3); ate.set([L * lado, y, zz], i * 3); jeito.set([r(), 1 / (30 + y * 0.022 + r() * 14), lado], i * 3); tipo[i] = TIPOS[Math.floor(r() * TIPOS.length)]; }
  }
  geo.setAttribute('de', new THREE.InstancedBufferAttribute(de, 3)); geo.setAttribute('ate', new THREE.InstancedBufferAttribute(ate, 3)); geo.setAttribute('jeito', new THREE.InstancedBufferAttribute(jeito, 3)); geo.setAttribute('tipo', new THREE.InstancedBufferAttribute(tipo, 1));
  const carros = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, transparent: true, depthWrite: false, vertexShader: `
uniform vec4 uCorte; uniform float uT; attribute vec3 de, ate, jeito; attribute float tipo; varying vec2 vQ, vI, vP; varying float vD, vZ, vF;
void main() {
  float k = fract(uT * jeito.y + jeito.x); vec3 w = mix(de, ate, k); w.z += sin(uT * .5 + jeito.x * 40.) * 1.2; float t = ${TAN.toFixed(5)};
  vec2 i = vec2(.5 + .5 * w.x / (w.y * t), .5 + ((w.z - ${OLHO.toFixed(1)}) / (w.y * t) * .5 - ${DESVIO}) * ${ASP.toFixed(4)});
  vec2 tam = vec2(13.5, 6.75) * vec2(1., ${ASP.toFixed(4)}) / (2. * w.y * t); tam = max(tam, vec2(.0016, .0016 * ${ASP.toFixed(4)}));
  vI = i; bool lado = abs(jeito.z) > .9; vec2 q = vec2(lado && jeito.z < 0. ? 1. - uv.x : uv.x, uv.y); vQ = (vec2(lado ? 0. : jeito.z > 0. ? 1. : 2., 7. - tipo) + clamp(q, .01, .99)) / vec2(3., 8.); vD = w.y; vZ = w.z; vF = smoothstep(0., .06, k) * smoothstep(1., .94, k);
  vP = (i + position.xy * tam - uCorte.xy) / uCorte.zw; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP - .5, 0., 1.);
}`, fragmentShader: COMUM + `
uniform sampler2D tCarro; uniform vec3 uSol; uniform float uCarro, uPronta, uForca; varying vec2 vQ, vI, vP; varying float vD, vZ, vF;
void main() {
  if (vP.x < 0. || vP.x > 1. || vP.y < 0. || vP.y > 1. || dist(vI) < vD - 14.) discard;
  vec4 k = texture2D(tCarro, vQ, -.4); vec3 c = k.rgb * uSol * uCarro * 1.15 + max(k.rgb - .8, 0.) * 3.;      // faróis e luzes passam do branco
  gl_FragColor = vec4(mix(c, uNevoa, nevoa(vD, vZ, vI) * .9) * uForca, k.a * vF * uPronta);
  #include <colorspace_fragment>
}` })); carros.position.z = -0.027; carros.renderOrder = -7; carros.frustumCulled = false; g.add(carros);

  let W = 1, H = 1, px = 0;
  return {
    g,
    medida(larg, alto) {
      W = larg; H = alto; quadro.scale.set(W, H, 1); carros.scale.set(W, H, 1);
      // cobre a janela inteira sem esticar; o ponto de fuga fica no meio, atrás dos potes
      const q = W / H; let cw = 0.985, ch = cw * ASP / q; if (ch > 0.985) { ch = 0.985; cw = ch * q / ASP; } U.uCorte.value.set((1 - cw) / 2, Math.max(0.0075, Math.min(0.9925 - ch, 0.42 - ch * 0.42)), cw, ch);
    },
    // cor: a parte `cidade` do clima (clima.js); nome: qual imagem; forca: 1 normal, menos quando o programa pede o fundo mais escuro
    anda(t, dt, cor, nome, olho, forca = 1, foco = 0.0008) {
      U.uFoco.value += (foco - U.uFoco.value) * Math.min(1, dt * 4); veste(nome); forca *= cor.forca;
      U.uAlto.value.setRGB(...cor.alto); U.uBaixo.value.setRGB(...cor.baixo); U.uNevoa.value.setRGB(...cor.nevoa); U.uSol.value.setRGB(...cor.sol); U.uDens.value = cor.dens; U.uCarro.value = cor.carro;
      U.uForca.value += (forca - U.uForca.value) * Math.min(1, dt * 2); U.uT.value = t; px += (Math.max(-1, Math.min(1, olho || 0)) - px) * Math.min(1, dt * 3); U.uPar.value.set(px * 0.012, 0);
      if (nova && (!tem || U.uPronta.value <= 0.02)) { if (U.tDia.value) U.tDia.value.dispose(); U.tDia.value = nova; nova = null; tem = quer; }
      { const abre = !faltam && tem && tem === quer; U.uPronta.value = Math.max(0, Math.min(1, U.uPronta.value + dt * (abre ? 0.9 : nova ? -2 : 0))); }
      quadro.visible = true; carros.visible = !faltam;
    },
  };
}
