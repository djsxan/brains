// Matéria de verdade para a sala: nogueira com veio e poros, e um mapa de desgaste (marcas de dedo, riscos finos, manchas)
// que entra em todo metal, laca e esmalte. O brilho de uma superfície real nunca é igual por inteiro; é essa diferença que
// faz o olho acreditar. São três imagens pequenas, feitas por programa (nenhuma foto), carregadas uma vez.
import * as THREE from '../vendor/three.module.js';

const url = (n) => new URL('../texturas/' + n + '.webp?v=1', import.meta.url).href, carrega = new THREE.TextureLoader(), guarda = {};
function tex(n, srgb) { if (guarda[n]) return guarda[n]; const t = carrega.load(url(n)); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = n === 'nogueira' ? 6 : 2; return (guarda[n] = t); }
// o reflexo do balcão (ver espelho, em cena.js): a mesma folha de valores para todos os tampos
export const ESPELHO = { tEsp: { value: null }, uEspM: { value: new THREE.Matrix4() }, uEsp: { value: 0 } };

// Fino: 0 no modo Leve (sem desgaste, sem verniz por cima), 1 na Média, 2 daí para cima.
export const FINO = { value: 2 };
export function afina(cena, q) { FINO.value = q; cena.traverse((o) => { const m = o.material; if (!m || !m.isMeshPhysicalMaterial || !(m.clearcoat > 0 || m.userData.verniz)) return; if (m.userData.verniz === undefined) m.userData.verniz = m.clearcoat; const v = q ? m.userData.verniz : 0; if (m.clearcoat !== v) { m.clearcoat = v; m.needsUpdate = true; } }); }
// Desgaste: não precisa de coordenada de textura na peça; usa a posição dela no espaço, já com a escala.
const feitos = new WeakSet();
export function gasta(mat, forca = 1, escala = 1.6) {
  if (!mat || feitos.has(mat) || !mat.isMeshStandardMaterial) return mat; feitos.add(mat);
  const antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey ? mat.customProgramCacheKey.call(mat) : '', u = { uFino: FINO, tGasto: { value: tex('gasto') }, uGasto: { value: new THREE.Vector2(forca, escala) } };
  mat.onBeforeCompile = (s, r) => {
    if (antes) antes.call(mat, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGasto;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 gp = position;\n#ifdef USE_INSTANCING\ngp = (instanceMatrix * vec4(gp, 1.)).xyz;\n#endif\nvGasto = mat3(modelMatrix) * gp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGasto; uniform sampler2D tGasto; uniform vec2 uGasto; uniform float uFino;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (uFino > .5) { vec3 a = texture2D(tGasto, (vGasto.xy + vGasto.z * vec2(.41, .73)) * uGasto.y).rgb, b = uFino < 1.5 ? vec3(.5, 0., .5) : texture2D(tGasto, (vGasto.yx * .9 - vGasto.z * vec2(.67, .29)) * uGasto.y * 2.7).rgb; float m = (a.b - .5) * .9 + (b.b - .5) * .5 + max(a.g, b.g) * .22; roughnessFactor = clamp(roughnessFactor * (1. + m * uGasto.x) + m * .05 * uGasto.x, .045, 1.); diffuseColor.rgb *= 1. + (a.r - .5) * .34 * uGasto.x - max(a.g, b.g) * .06 * uGasto.x; }');
  };
  mat.customProgramCacheKey = () => chave + 'gasto'; mat.needsUpdate = true; return mat;
}
// A cada peça parada do cenário: desgaste no brilho e, se ela ainda não tem, o reflexo da sala.
export function veste(raiz, env, forca = 1) {
  raiz.traverse((o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m || !m.isMeshStandardMaterial || o.isSkinnedMesh) continue; if (env && !m.envMap) { m.envMap = env; m.envMapIntensity = m.userData.ambiente || (m.metalness > 0.5 ? 0.85 : 0.45); } gasta(m, forca); } });
}
// Nogueira envernizada. `vezes`: quantas vezes o veio se repete no comprimento e na largura da peça.
export function madeira(env, vezes, { cor = 0xffffff, rug = 0.42, verniz = 0.5, espelho = false, ripas = false } = {}) {
  const pega = (n, srgb) => { const t = tex(n, srgb).clone(); t.repeat.set(...vezes); if (ripas) { t.rotation = Math.PI / 2; } t.needsUpdate = true; return t; };
  const m = new THREE.MeshPhysicalMaterial({ map: tex('nogueira', true), normalMap: tex('nogueira-n'), normalScale: new THREE.Vector2(0.35, 0.35), color: cor, roughness: rug, clearcoat: verniz, clearcoatRoughness: 0.24, envMap: env, envMapIntensity: 0.5 }), uV = { value: new THREE.Vector4(vezes[0], vezes[1], ripas ? 1 : 0, 0) };
  gasta(m, 0.8); const antes = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    antes.call(m, s, r); s.uniforms.uVeio = uV; if (espelho) Object.assign(s.uniforms, ESPELHO);
    // cada ripa pega um pedaço diferente da tábua
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uVeio; varying vec4 vEsp; varying float vCima; uniform mat4 uEspM;').replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec2 q = uVeio.z > .5 ? vec2(uv.y, uv.x) * uVeio.xy : uv * uVeio.xy;
      #ifdef USE_INSTANCING
        q += vec2(fract(float(gl_InstanceID) * .618), fract(float(gl_InstanceID) * .377));
      #endif
        vMapUv = q; vNormalMapUv = q; }`).replace('#include <project_vertex>', '#include <project_vertex>\nvCima = normalize(mat3(modelMatrix) * normal).y; vEsp = uEspM * (modelMatrix * vec4(position, 1.));');
    if (espelho) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tEsp; uniform float uEsp; varying vec4 vEsp; varying float vCima;').replace('#include <opaque_fragment>', `
      if (uEsp > 0. && vCima > .9) { vec2 e = vEsp.xy / vEsp.w; vec3 r = vec3(0.); float w = 0.; for (int i = 0; i < 9; i++) { float k = float(i) - 4., p = exp(-k * k * .11); r += min(texture2D(tEsp, e + vec2(sin(k * 7.) * .0022, k * .0075 * (.5 + roughnessFactor))).rgb, 3.) * p; w += p; }
        float f = .05 + .95 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.); outgoingLight = outgoingLight * (1. - f * .35 * uEsp) + r / w * f * uEsp * (1. - .5 * smoothstep(.3, .7, roughnessFactor)); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'madeira' + (espelho ? 'E' : ''); return m;
}
// Teto no brilho: um reflexo fino e forte demais vence o antisserrilhado e a borda fica piscando. Vale para tudo que recebe luz.
THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment.replace('gl_FragColor', '#ifdef STANDARD\n{ float pico = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (pico > 1.) outgoingLight *= (1. + (pico - 1.) / (1. + (pico - 1.) * .55)) / pico; }\n#endif\ngl_FragColor');
