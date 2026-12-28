// A cabeça de perto: pele com poro e ruga, olho molhado e cabelo feito de fios. Só da qualidade Média para cima, e só nas
// cabeças que têm os arquivos em `pele/` (feitos por ferramentas/cabeca/faz.py a partir das peles CC0 do MakeHuman).
import * as THREE from '../vendor/three.module.js';

export const CABECAS = { anciao: null, diplomata: 'bob02', capita: 'ponytail01', forasteiro: 'short02', cientista: 'braid01', viajante: 'long01', mecanico: 'short03', piloto: 'short04', t1: null, t2: 'short04', t3: null };      // cabeça: o cabelo dela que já tem direção de fio
export const LUZ = { tSala: { value: null }, uSala: { value: 1 }, uPx: { value: 0.001 }, uPerto: { value: 1 }, uAmb: { value: new THREE.Color(0) } };      // o que o olho molhado reflete; tamanho de um pixel a 1 m
// Cabeças da turma: nada delas fica em `pele/`. O pacote chega decifrado por turma.js: [tamanho do índice][índice][arquivos].
const daTurma = (id) => /^t\d$/.test(id), pacotes = {};
export function abrePacote(id, pega) {
  return pacotes[id] || (pacotes[id] = pega().then((b) => { if (!b) return null; const n = new DataView(b).getUint32(0, true), o = {}; let p = 4 + n; for (const [nome, t] of JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))) { o[nome] = b.slice(p, p + t); p += Math.ceil(t / 4) * 4; } return o; }).catch(() => { delete pacotes[id]; return null; }));
}
const url = (n) => new URL('../pele/' + n + '?v=2', import.meta.url).href, carrega = new THREE.TextureLoader(), guarda = {};
const vazio = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
// a textura entra num valor compartilhado: enquanto não chega, vale uma cor neutra
function tex(n, { srgb = false, repete = false, neutra = [128, 128, 255] } = {}) {
  if (guarda[n]) return guarda[n]; const u = guarda[n] = { value: vazio(...neutra), pronta: { value: 0 } };
  const usa = (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.premultiplyAlpha = false; t.needsUpdate = true; u.value = t; u.pronta.value = 1; };
  const q = /^(t\d)\/(.+)$/.exec(n); if (q) (pacotes[q[1]] || Promise.resolve(null)).then((o) => (o && o[q[2] + '.webp'] ? createImageBitmap(new Blob([o[q[2] + '.webp']], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then((im) => usa(new THREE.Texture(im))) : 0)).catch(() => { /* fica a pele de antes */ }); else carrega.load(url(n + '.webp'), usa);
  return u;
}
const RE = THREE.ShaderChunk.lights_physical_pars_fragment;
const troca = (s, a, b) => { if (!s.includes(a)) throw new Error('pele: mudou o trecho ' + a.slice(0, 40)); return s.replace(a, b); };
// acrescenta trechos ao material por cima do que ele já faz (a luz do pote, a cor escolhida no camarim)
function emenda(m, chave, uni, muda) {
  const antes = m.onBeforeCompile, k = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : ''; m.onBeforeCompile = (s, r) => { if (antes) antes.call(m, s, r); if (!uni.uLiga.value) return; Object.assign(s.uniforms, uni); muda(s); }; m.customProgramCacheKey = () => k + chave + uni.uLiga.value; m.needsUpdate = true;
}
const QUADRO = `
vec3 lePar(vec2 r) { return vec3(r * 2. - 1., 0.); }
mat3 quadroUV(vec3 p, vec3 n, vec2 uv) { vec3 a = dFdx(p), b = dFdy(p); vec2 c = dFdx(uv), d = dFdy(uv); vec3 e = cross(b, n), f = cross(n, a), t = e * c.x + f * d.x, q = e * c.y + f * d.y; float m = max(dot(t, t), dot(q, q)), k = m == 0. ? 0. : inversesqrt(m); return mat3(t * k, q * k, n); }`;

// ---------- pele ----------
// Três coisas separam pele de plástico: o relevo (ruga da foto e poro fino por cima), o brilho desigual (testa e nariz mais
// oleosos, lábio úmido) e a luz que entra e sai: a sombra começa avermelhada, e a orelha contra o sol acende por dentro.
// As formas do rosto só guardam posição, não para onde a pele aponta. Na piscada isso aparece: a pálpebra desce e continua
// sombreada como a dobra de onde saiu. Aqui vai, por vértice, quanto a direção muda com o olho fechado (w: de que lado é).
function piscada(o) {
  const g = o.geometry, D = o.morphTargetDictionary || {}, M = g.morphAttributes.position, n = g.attributes.position.count; if (g.attributes.aPisca) return; const a = new Float32Array(n * 4), L = M && M[D.eyeBlinkLeft], R = M && M[D.eyeBlinkRight];
  if (L && R) { const q = new THREE.BufferGeometry(), p0 = g.attributes.position.clone(), p1 = p0.clone(); for (let i = 0; i < n; i++) p1.setXYZ(i, p0.getX(i) + L.getX(i) + R.getX(i), p0.getY(i) + L.getY(i) + R.getY(i), p0.getZ(i) + L.getZ(i) + R.getZ(i)); q.setIndex(g.index); q.setAttribute('position', p0); q.computeVertexNormals(); const n0 = q.attributes.normal.clone(); q.setAttribute('position', p1); q.computeVertexNormals(); const n1 = q.attributes.normal; let e = 0; for (let i = 0; i < n; i++) if (p0.getX(i) > 0) e += Math.abs(L.getY(i)) - Math.abs(R.getY(i));
    for (let i = 0; i < n; i++) a.set([n1.getX(i) - n0.getX(i), n1.getY(i) - n0.getY(i), n1.getZ(i) - n0.getZ(i), (p0.getX(i) > 0) === (e > 0) ? 0 : 1], i * 4); }
  g.setAttribute('aPisca', new THREE.BufferAttribute(a, 4));
}
function pele(o, m, id, liga) {
  piscada(o);
  const u = { uLiga: liga, tPele: tex(daTurma(id) ? id + '/cor' : id, { srgb: true }), tRelevo: tex(daTurma(id) ? id + '/relevo' : id + '-r'), uRec: { value: daTurma(id) ? new THREE.Vector4(0, 0, 1, 1) : new THREE.Vector4(0.635, 0.17, 0.365, 0.69) }, uZon: { value: daTurma(id) ? new THREE.Vector4(-0.00822, 0.00725, 1.00822, 0.99565) : new THREE.Vector4(0, 0, 1, 1) }, tPoro: tex('poro', { repete: true }), tZona: tex('zona', { neutra: [0, 0, 60] }), uPerto: LUZ.uPerto, uPisca: (m.userData.pisca = { value: new THREE.Vector2() }) }; u.uTemPele = u.tPele.pronta;
  emenda(m, 'pele', u, (s) => {
    s.vertexShader = troca(troca(troca(s.vertexShader, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float fecha = clamp(aPisca.w < .5 ? uPisca.x : uPisca.y, 0., 1.); objectNormal = normalize(objectNormal + aPisca.xyz * fecha); vLid = clamp(length(aPisca.xyz) * fecha * 1.6, 0., 1.); }'), '#include <common>', '#include <common>\nattribute vec4 aPisca; uniform vec2 uPisca; varying float vLid; varying vec3 vResto, vRestoN; varying mat3 vParaVista;'), '#include <begin_vertex>', '#include <begin_vertex>\nvResto = position; vRestoN = normal; vParaVista = normalMatrix;');
    let f = s.fragmentShader;
    f = troca(f, '#include <common>', '#include <common>\nvarying float vLid; varying vec3 vResto, vRestoN; varying mat3 vParaVista; uniform sampler2D tPele, tRelevo, tPoro, tZona; uniform vec4 uRec, uZon; uniform float uTemPele, uPerto; vec3 gLisa, gZona; float gVao, gPele;' + QUADRO);
    f = troca(f, '#include <map_fragment>', `
      vec2 pq = (vMapUv - uRec.xy) / uRec.zw; gPele = uTemPele * step(0., pq.x) * step(pq.x, 1.) * step(0., pq.y) * step(pq.y, 1.); vec4 relevo = gPele > 0. ? texture2D(tRelevo, pq) : vec4(.5, .5, 1., 1.); gZona = gPele > 0. ? texture2D(tZona, uZon.xy + pq * uZon.zw).rgb : vec3(0., 0., .2); gVao = mix(relevo.b, max(relevo.b, .92), vLid);
      vec3 rw = pow(abs(normalize(vRestoN)), vec3(5.)); rw /= rw.x + rw.y + rw.z; vec3 rp = vResto * 29., px = vec3(.5, .5, 1.), py = px, pz = px; if (uPerto > 0.) { px = mix(px, texture2D(tPoro, rp.zy).rgb, uPerto); py = mix(py, texture2D(tPoro, rp.xz).rgb, uPerto); pz = mix(pz, texture2D(tPoro, rp.xy).rgb, uPerto); } float furo = dot(vec3(px.b, py.b, pz.b), rw);      // de longe o poro some e nem é lido

      { vec4 grande = texture2D(map, vMapUv); vec3 perto = texture2D(tPele, pq).rgb; diffuseColor.rgb *= mix(grande.rgb, perto, gPele);
        diffuseColor.rgb *= mix(vec3(1.), vec3(1.05, .93, .90), clamp((1. - furo) * 1.2, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, .90, .87), gZona.g * .5); }`);
    f = troca(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.56, .37, gZona.b); roughnessFactor = mix(roughnessFactor, .27, gZona.r * .85); roughnessFactor = clamp(roughnessFactor + (1. - furo) * .30 + (1. - gVao) * .12, .2, .9);');
    f = troca(f, '#include <normal_fragment_maps>', `gLisa = normal;
      { float perto = 1. - smoothstep(.55, 2.2, vViewPosition.z), poroK = (.55 + .45 * gZona.b) * (1. - gZona.r) * .75; mat3 q = quadroUV(-vViewPosition, normal, vMapUv); vec2 r = relevo.rg * 2. - 1.; r *= gPele * step(.02, abs(relevo.r - .5) + abs(relevo.g - .5));
        vec3 o = vec3(0., px.g - .5, px.r - .5) * rw.x + vec3(py.r - .5, 0., py.g - .5) * rw.y + vec3(pz.r - .5, pz.g - .5, 0.) * rw.z; normal = normalize(q[2] + (q[0] * r.x + q[1] * r.y) * .85 + vParaVista * o * 2. * poroK * mix(.4, 1., perto)); }`);
    // a luz direta: o vermelho anda mais longe dentro da pele que o verde e o azul, e nas partes finas atravessa
    f = troca(f, '#include <lights_physical_pars_fragment>', troca(RE, 'reflectedLight.directDiffuse += irradiance * diffuseBRDF', `
	{ float cru = dot(normalize(mix(geometryNormal, gLisa, .55)), directLight.direction); vec3 w = vec3(.34, .13, .07), nl = vec3(dot(gLisa, directLight.direction), cru, dotNL); irradiance = directLight.color * pow(clamp((nl + w) / (1. + w), 0., 1.), vec3(1.25)) * mix(.62, 1., gVao);
	  float passa = pow(clamp(dot(geometryViewDir, -normalize(directLight.direction + gLisa * .35)), 0., 1.), 2.5) * gZona.g; reflectedLight.directDiffuse += directLight.color * passa * vec3(1., .22, .10) * .16 * material.diffuseContribution; reflectedLight.directSpecular *= mix(.45, 1., gVao); }
	reflectedLight.directDiffuse += irradiance * diffuseBRDF`));
    f = troca(f, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= pow(vec3(gVao), vec3(1.5, 1.9, 2.1)); reflectedLight.indirectSpecular *= gVao * gVao;\n{ float nv = 1. - clamp(dot(gLisa, normalize(vViewPosition)), 0., 1.); reflectedLight.directDiffuse *= 1. + .55 * nv * nv * nv; reflectedLight.indirectDiffuse *= 1. + .5 * nv * nv * nv; }      // a penugem clareia o contorno');
    s.fragmentShader = f;
  });
}

// ---------- olho ----------
// A malha tem o globo e, na frente, a córnea, que apontava para um canto transparente da textura. Agora ela reflete a sala.
function centros(g) {
  if (g.attributes.aOlho) return; const p = g.attributes.position, a = new Float32Array(p.count * 4), c = [-1, 1].map((l) => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) if (p.getX(i) * l > 0) b.expandByPoint(v.fromBufferAttribute(p, i)); return b; });
  for (let i = 0; i < p.count; i++) { const b = c[p.getX(i) > 0 ? 1 : 0]; a.set([(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2, (b.max.y - b.min.y) / 2], i * 4); } g.setAttribute('aOlho', new THREE.BufferAttribute(a, 4));
  // a córnea por último: ela é transparente e, desenhada antes, o globo cobria o reflexo dela
  const x = g.index, t = g.attributes.uv, fora = [], dentro = []; for (let i = 0; i < x.count; i += 3) { const q = x.getX(i); (t.getX(q) > 0.86 && t.getY(q) > 0.86 ? fora : dentro).push(q, x.getX(i + 1), x.getX(i + 2)); } g.setIndex(dentro.concat(fora));
}
// A íris vira castanho (era vermelha), mais clara embaixo, onde cai a luz que a córnea junta.
function olho(o, m, id, liga) {
  centros(o.geometry); const u = { uLiga: liga, uIris: { value: daTurma(id) ? 0.5 : 1 }, tOlho: tex('olho', { srgb: true }), tSala: LUZ.tSala, uSala: LUZ.uSala }; u.uTemPele = u.tOlho.pronta;
  emenda(m, 'olho', u, (s) => {
    s.vertexShader = troca(troca(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aOlho; varying vec3 vOlho, vMundo;'), '#include <project_vertex>', '#include <project_vertex>\nvOlho = (transformed - aOlho.xyz) / aOlho.w; vMundo = (modelMatrix * vec4(transformed, 1.)).xyz;');
    let f = troca(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vOlho, vMundo; uniform sampler2D tOlho; uniform samplerCube tSala; uniform float uSala, uTemPele, uIris; float gCornea;');
    f = troca(f, '#include <map_fragment>', 'gCornea = step(.86, vMapUv.x) * step(.86, vMapUv.y); { vec4 k = mix(texture2D(map, vMapUv), texture2D(tOlho, vMapUv), uTemPele); float iris = smoothstep(.004, .03, k.r - max(k.g, k.b) * 1.5) * step(k.g, .2); k.rgb = mix(k.rgb, k.r * uIris * vec3(1.35, .70, .30) * (1. + .9 * smoothstep(.15, -.35, vOlho.y)), iris); k.rgb *= mix(vec3(1.), vec3(1.05, .97, .92), smoothstep(.12, .3, k.g)); diffuseColor *= vec4(k.rgb, 1.); if (gCornea > .5) diffuseColor = vec4(0., 0., 0., 1.); }');
    f = troca(f, '#include <alphatest_fragment>', '');
    f = troca(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gCornea > .5 ? .06 : .30;');
    // a pálpebra faz sombra no alto do olho e nos cantos; por cima de tudo, a lágrima reflete a janela
    f = troca(f, '#include <opaque_fragment>', `{ float sombra = (1. - .72 * smoothstep(.02, .52, vOlho.y)) * (1. - .45 * smoothstep(.45, .95, abs(vOlho.x))) * (1. - .30 * smoothstep(-.25, -.6, vOlho.y)); vec3 V = normalize(cameraPosition - vMundo), N = normalize((vec4(normal, 0.) * viewMatrix).xyz), R = reflect(-V, N) + 1e-4; float F = .025 + .975 * pow(1. - clamp(dot(N, V), 0., 1.), 5.);
      const vec3 B = vec3(2.6, 2., 2.6); vec3 p0 = clamp(vMundo, -B * .85, B * .85), m0 = max((B - p0) / R, (-B - p0) / R); vec3 refl = min(textureCube(tSala, (p0 + R * min(m0.x, min(m0.y, m0.z))) / B * vec3(10., 6., 10.)).rgb, 6.) * uSala * (gCornea > .5 ? min(F, .16) * 10. : min(F, .07) * 1.6) * mix(.25, 1., sombra);
      if (gCornea > .5) { outgoingLight = reflectedLight.directSpecular * 1.4 + refl; diffuseColor.a = clamp(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), 0., 1.); outgoingLight /= max(diffuseColor.a, .02); if (diffuseColor.a < .01) discard; } else { outgoingLight = outgoingLight * sombra + refl; diffuseColor.a = 1.; } }
      #include <opaque_fragment>`);
    s.fragmentShader = f;
  });
}

// ---------- cabelo ----------
// O brilho de um fio não é um ponto, é uma faixa que cruza o cabelo: um reflexo claro perto da raiz e outro, da cor do
// cabelo, um pouco abaixo. A direção de cada fio vem de um mapa; nos fios soltos, da própria curva.
const FIO_RE = troca(troca(RE, 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;', `
	{ vec3 T1 = normalize(gFio + gLisaC * (-.10 + gRisco * .16)), T2 = normalize(gFio + gLisaC * (.16 + gRisco * .22)), H = normalize(directLight.direction + geometryViewDir); float a = dot(T1, H), b = dot(T2, H), s1 = sqrt(max(0., 1. - a * a)), s2 = sqrt(max(0., 1. - b * b)), lado = smoothstep(-.25, .45, dot(gLisaC, directLight.direction));
	  reflectedLight.directSpecular += directLight.color * lado * (pow(s1, 70.) * .010 + pow(s2, 20.) * .050 * material.diffuseContribution * (.5 + gRisco)) * (.35 + 1.1 * gBrilho); }`), 'reflectedLight.directDiffuse += irradiance * diffuseBRDF', `
	{ float tl = dot(gFio, directLight.direction), k = sqrt(max(0., 1. - tl * tl)), w = clamp((dot(gLisaC, directLight.direction) + .30) / 1.30, 0., 1.); irradiance = directLight.color * w * mix(1., k, .7) * .92; }
	reflectedLight.directDiffuse += irradiance * diffuseBRDF`);
const FIO_PARS = 'vec3 gFio, gLisaC; float gRisco, gBrilho;';
// A direção do desenho sobre a malha, vértice por vértice e alisada: calculada por triângulo ela deixaria o cabelo em blocos.
function direcoes(g) {
  if (g.attributes.aDu) return; const p = g.attributes.position, t = g.attributes.uv, x = g.index, n = p.count, U = new Float32Array(n * 3), V = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mesmo = new Map(), dono = new Int32Array(n);
  for (let i = 0; i < x.count; i += 3) { const [i0, i1, i2] = [x.getX(i), x.getX(i + 1), x.getX(i + 2)]; a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1).sub(a); c.fromBufferAttribute(p, i2).sub(a); const u1 = t.getX(i1) - t.getX(i0), v1 = t.getY(i1) - t.getY(i0), u2 = t.getX(i2) - t.getX(i0), v2 = t.getY(i2) - t.getY(i0), d = u1 * v2 - u2 * v1; if (Math.abs(d) < 1e-12) continue; const s = Math.sign(d); for (const j of [i0, i1, i2]) for (const [e, k] of [['x', 0], ['y', 1], ['z', 2]]) { U[j * 3 + k] += (b[e] * v2 - c[e] * v1) * s; V[j * 3 + k] += (c[e] * u1 - b[e] * u2) * s; } }
  g.setAttribute('aDu', new THREE.BufferAttribute(U, 3)); g.setAttribute('aDv', new THREE.BufferAttribute(V, 3));
}
function cabelo(o, m, id, liga, solto) {
  direcoes(o.geometry);
  const u = { uLiga: liga, tDir: tex(id + '-d', { neutra: [255, 128, 128] }), tCab: tex(id, { srgb: true }) }; u.uTemPele = u.tCab.pronta;
  emenda(m, 'cabelo' + (solto ? 'S' : ''), u, (s) => {
    s.vertexShader = troca(troca(s.vertexShader, '#include <common>', '#include <common>\nattribute vec3 aDu, aDv; varying vec3 vDu, vDv;'), '#include <begin_vertex>', '#include <begin_vertex>\nvDu = normalMatrix * aDu * 1e4; vDv = normalMatrix * aDv * 1e4;');
    let f = troca(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vDu, vDv; uniform sampler2D tDir, tCab; uniform float uTemPele; vec4 gDir;' + FIO_PARS);
    f = troca(f, '#include <map_fragment>', `{ vec4 k = texture2D(tCab, vMapUv); gDir = texture2D(tDir, vMapUv); gDir.xy = gDir.xy * 2. - 1.; gRisco = gDir.b; vec4 q = mix(texture2D(map, vMapUv), k, uTemPele); q.rgb *= .30 + .55 * gRisco + .95 * gRisco * gRisco; q.a = clamp(q.a + (gRisco - .5) * .55 * smoothstep(1., .75, q.a) * step(.03, q.a), 0., 1.); diffuseColor *= q; }`);
    f = troca(f, '#include <normal_fragment_maps>', `{ if (!gl_FrontFacing) normal = normalize(mix(normal, uUpV, .75)); gLisaC = normal; float an = atan(gDir.y, gDir.x) * .5; vec2 d = vec2(cos(an), sin(an)); gFio = vDu * d.x + vDv * d.y; gFio = normalize(gFio - normal * dot(gFio, normal) + 1e-5); if (dot(gFio, uUpV) > 0.) gFio = -gFio; vec3 lado = cross(gFio, normal); normal = normalize(normal + lado * (gRisco - .5) * .55); gBrilho = gRisco; }`);
    f = troca(f, '#include <lights_physical_pars_fragment>', FIO_RE); f = troca(f, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= .55 + .55 * gRisco; reflectedLight.indirectSpecular *= .16;'); s.fragmentShader = f;
  });
}
// Fios soltos: tiras finas viradas para a câmera, nunca mais finas que um pixel (o que falta de largura vira transparência).
const fioGeo = {};
function tiras(curvas, normais, PT, largura, cores) {      // curvas: Float32Array com PT pontos por fio
  const K = curvas.length / 3 / PT, n = K * PT * 2, pos = new Float32Array(n * 3), tan = new Float32Array(n * 3), nor = new Float32Array(n * 3), inf = new Float32Array(n * 4), cor = new Float32Array(n * 3).fill(1), idx = new Uint32Array(K * (PT - 1) * 6); let q = 0;
  for (let k = 0; k < K; k++) { const tom = Math.random(), larg = largura * (0.6 + Math.random() * 0.7); for (let i = 0; i < PT; i++) { const a = (k * PT + Math.max(0, i - 1)) * 3, b = (k * PT + Math.min(PT - 1, i + 1)) * 3, c = (k * PT + i) * 3; for (let l = 0; l < 2; l++) { const v = (k * PT + i) * 2 + l; for (let e = 0; e < 3; e++) { pos[v * 3 + e] = curvas[c + e]; tan[v * 3 + e] = curvas[b + e] - curvas[a + e]; nor[v * 3 + e] = normais[k * 3 + e]; if (cores) cor[v * 3 + e] = cores[k * 3 + e]; } inf.set([l * 2 - 1, i / (PT - 1), tom, larg], v * 4); }
    if (i < PT - 1) { const v = (k * PT + i) * 2; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], q); q += 6; } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aTan', new THREE.BufferAttribute(tan, 3)); g.setAttribute('aFio', new THREE.BufferAttribute(inf, 4)); g.setAttribute('aCor', new THREE.BufferAttribute(cor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
export function materialFio(cor, liga, { claro = 0.5, corta = null, contorno = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }); if (corta) m.clippingPlanes = corta; m.userData.fio = { claro, contorno }; return m;
}
// A luz do fio é calculada nos vértices, não em cada pixel: são milhares de tiras finas e transparentes, umas sobre as outras.
export function vesteFio(m, liga) {
  const preso = m.userData.mexe; emenda(m, preso ? 'fioP' : 'fio', { uLiga: liga, ...(preso ? { tMexe: preso } : {}), uPx: LUZ.uPx, uAmb: LUZ.uAmb, uClaro: { value: m.userData.fio.claro }, uSoContorno: { value: m.userData.fio.contorno }, uCuca: (m.userData.cuca = { value: new THREE.Vector4(0, 0, 0, 0) }) }, (s) => {
    s.vertexShader = troca(troca(s.vertexShader, '#include <common>', (preso ? `#define PRESO
      uniform highp sampler2D tMexe; attribute vec3 aDono, aBar; vec3 mexeu(float i) { int n = int(i + .5); return texelFetch(tMexe, ivec2(n % 64, n / 64), 0).xyz; }
` : '') + `#include <common>
      attribute vec3 aTan, aCor; attribute vec4 aFio; varying vec4 vFio; varying vec3 vCorFio, vLuzD, vLuzE; varying float vNV; uniform float uPx, uClaro; uniform vec3 uAmb; uniform vec4 uCuca;
      #define dFdx(x) ((x) * 0.)
      #define dFdy(x) ((x) * 0.)
      #include <lights_pars_begin>
      void umaLuz(vec3 cor, vec3 L, vec3 V, vec3 N, vec3 T, float r) { vec3 H = normalize(L + V); float a = dot(normalize(T + N * (-.10 + r * .16)), H), b = dot(normalize(T + N * (.16 + r * .22)), H), tl = dot(T, L), nl = dot(N, L), s1 = sqrt(max(0., 1. - a * a)), s2 = sqrt(max(0., 1. - b * b));
        vLuzD += cor * RECIPROCAL_PI * .92 * clamp((nl + .30) / 1.30, 0., 1.) * mix(1., sqrt(max(0., 1. - tl * tl)), .7); float lado = smoothstep(-.25, .45, nl); vLuzD += cor * lado * pow(s2, 26.) * .10 * RECIPROCAL_PI * (.5 + r); vLuzE += cor * lado * pow(s1, 110.) * .040; }`), '#include <project_vertex>', `
      vCorFio = aCor * uClaro * (.52 + .80 * aFio.z * aFio.z + .12 * smoothstep(0., .4, aFio.y));
      { float inc = .24 * uCuca.w * smoothstep(0., 1., (transformed.y - uCuca.y - .022) / .05); transformed += (transformed - vec3(uCuca.x, uCuca.y + .022, uCuca.z)) * vec3(1., 1.1, 1.) * inc; }
      #ifdef PRESO
        transformed += mexeu(aDono.x) * aBar.x + mexeu(aDono.y) * aBar.y + mexeu(aDono.z) * aBar.z;
      #endif
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); vec3 T = normalize((modelViewMatrix * vec4(aTan, 0.)).xyz), N = normalize(vNormal), V = normalize(-mvPosition.xyz); float r = .25 + .6 * aFio.z; vNV = dot(N, V);
      { vec3 lado = normalize(cross(T, V)); float w = aFio.w * (1. - .75 * aFio.y * aFio.y), menor = uPx * -mvPosition.z * .62; vFio = vec4(aFio.xyz, min(1., w / menor)); mvPosition.xyz += lado * aFio.x * max(w, menor); }
      vLuzD = uAmb; vLuzE = vec3(0.); IncidentLight luzI;
      #if NUM_HEMI_LIGHTS > 0
        for (int i = 0; i < NUM_HEMI_LIGHTS; i ++) vLuzD += getHemisphereLightIrradiance(hemisphereLights[ i ], N) * RECIPROCAL_PI;
      #endif
      #if NUM_DIR_LIGHTS > 0
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i ++) { umaLuz(directionalLights[ i ].color, directionalLights[ i ].direction, V, N, T, r); }
        #pragma unroll_loop_end
      #endif
      #if NUM_SPOT_LIGHTS > 0
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_SPOT_LIGHTS; i ++) { getSpotLightInfo(spotLights[ i ], mvPosition.xyz, luzI); umaLuz(luzI.color, luzI.direction, V, N, T, r); }
        #pragma unroll_loop_end
      #endif
      #if NUM_POINT_LIGHTS > 0
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_POINT_LIGHTS; i ++) { getPointLightInfo(pointLights[ i ], mvPosition.xyz, luzI); umaLuz(luzI.color, luzI.direction, V, N, T, r); }
        #pragma unroll_loop_end
      #endif
      vFio.w *= step(-.45, vNV); gl_Position = projectionMatrix * mvPosition;`);
    let f = troca(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec4 vFio; varying vec3 vCorFio, vLuzD, vLuzE; varying float vNV; uniform float uSoContorno;');
    f = troca(f, '#include <map_fragment>', 'diffuseColor.rgb *= vCorFio; diffuseColor.a *= mix(1., .82, smoothstep(.25, .8, vNV) * uSoContorno) * vFio.w * smoothstep(1., .72, vFio.y) * smoothstep(1., .35, abs(vFio.x)); if (diffuseColor.a < .02) discard;');
    f = troca(f, '#include <normal_fragment_maps>', 'normal = normalize(vNormal);'); f = troca(f, '#include <aomap_fragment>', 'reflectedLight.directDiffuse = vLuzD * diffuseColor.rgb; reflectedLight.directSpecular = vLuzE; reflectedLight.indirectDiffuse = reflectedLight.indirectSpecular = vec3(0.);');
    for (const n of ['lights_physical_fragment', 'lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end']) f = troca(f, '#include <' + n + '>', '');
    s.fragmentShader = f;
  });
}
async function fiosDe(id) {
  if (fioGeo[id]) return fioGeo[id];
  return (fioGeo[id] = (daTurma(id) ? (pacotes[id] || Promise.resolve(null)).then((o) => { if (!o || !o['soltos.fios']) throw new Error('sem fios'); return o['soltos.fios']; }) : fetch(url(id + '.fios')).then((r) => { if (!r.ok) throw new Error('fios ' + r.status); return r.arrayBuffer(); })).then((b) => {
    const d = new DataView(b), K = d.getUint32(0, true), PT = d.getUint32(4, true), F = (i) => d.getFloat32(8 + i * 4, true), c = new Float32Array(K * PT * 3), n = new Float32Array(K * 3), t = new Float32Array(K * 3), o = 32 + K * PT * 6;
    for (let i = 0; i < c.length; i++) c[i] = F(i % 3) + d.getUint16(32 + i * 2, true) / 65535 * F(3 + i % 3); for (let i = 0; i < n.length; i++) { n[i] = d.getInt8(o + i) / 127; t[i] = (d.getUint8(o + K * 3 + i) / 255) ** 2.2; } return tiras(c, n, PT, 0.00016, t);
  }).catch((e) => { delete fioGeo[id]; throw e; }));
}
// Pelos presos à pele (barba, bigode, sobrancelha, cabelo raspado): cada um nasce num triângulo do rosto e anda com ele. O
// quanto cada vértice usado andou vai para uma textura pequena, refeita quando a expressão muda.
const presoGeo = {};
export async function presos(id, pele, corta) {
  const o = daTurma(id) ? await (pacotes[id] || null) : null, b = o && o['presos.fio']; if (!b || !pele) return null;
  const d = new DataView(b), K = d.getUint32(0, true), PT = d.getUint32(4, true), NV = d.getUint32(8, true), F = (i) => d.getFloat32(12 + i * 4, true); let p = 36; const oPts = p, oTri = (p += K * PT * 6), oUsa = (p += K * 6), oNor = (p += NV * 2), oCor = (p += K * 3), oBar = p + K * 3;
  const usa = Array.from({ length: NV }, (_, i) => d.getUint16(oUsa + i * 2, true));
  if (!presoGeo[id]) {
    const c = new Float32Array(K * PT * 3), n = new Float32Array(K * 3), t = new Float32Array(K * 3); for (let i = 0; i < c.length; i++) c[i] = F(i % 3) + d.getUint16(oPts + i * 2, true) / 65535 * F(3 + i % 3); for (let i = 0; i < n.length; i++) { n[i] = d.getInt8(oNor + i) / 127; t[i] = (d.getUint8(oCor + i) / 255) ** 2.2; }
    const g = tiras(c, n, PT, 0.00012, t), dono = new Float32Array(K * PT * 6), bar = new Float32Array(K * PT * 6); for (let k = 0; k < K; k++) for (let i = 0; i < PT * 2; i++) for (let e = 0; e < 3; e++) { const q = (k * PT * 2 + i) * 3 + e; dono[q] = d.getUint16(oTri + (k * 3 + e) * 2, true); bar[q] = d.getUint8(oBar + k * 3 + e) / 255; }
    g.setAttribute('aDono', new THREE.BufferAttribute(dono, 3)); g.setAttribute('aBar', new THREE.BufferAttribute(bar, 3)); presoGeo[id] = g;
  }
  const L = 64, A = Math.ceil(NV / L), dado = new Float32Array(L * A * 4), tx = new THREE.DataTexture(dado, L, A, THREE.RGBAFormat, THREE.FloatType); tx.needsUpdate = true;
  const M = pele.geometry.morphAttributes.position, leva = M.map((a) => { const r = new Float32Array(NV * 3); let m = 0; for (let i = 0; i < NV; i++) { const v = usa[i]; m = Math.max(m, Math.abs(r[i * 3] = a.getX(v)), Math.abs(r[i * 3 + 1] = a.getY(v)), Math.abs(r[i * 3 + 2] = a.getZ(v))); } return m > 1e-5 ? r : null; }), antes = new Float32Array(M.length).fill(9);
  const k = new THREE.Mesh(presoGeo[id], materialFio(0xffffff, null, { claro: 1.15, corta, contorno: 0.4 })); k.renderOrder = 4; k.userData.fios = true; k.material.userData.mexe = { value: tx };
  k.userData.anda = () => { const w = pele.morphTargetInfluences; let mudou = false; for (let i = 0; i < antes.length; i++) if (leva[i] && Math.abs(w[i] - antes[i]) > 2e-3) { mudou = true; break; } if (!mudou) return; dado.fill(0); for (let i = 0; i < antes.length; i++) { antes[i] = w[i]; const r = leva[i], f = w[i]; if (!r || Math.abs(f) < 1e-3) continue; for (let v = 0; v < NV; v++) { dado[v * 4] += r[v * 3] * f; dado[v * 4 + 1] += r[v * 3 + 1] * f; dado[v * 4 + 2] += r[v * 3 + 2] * f; } } tx.needsUpdate = true; };
  return k;
}
// Bigode de fios, no lugar do tubo: saem do meio, deitam para os lados e se juntam na ponta enrolada.
export function bigodeFios(curva, escala) {
  const K = 900, PT = 9, c = new Float32Array(K * PT * 3), n = new Float32Array(K * 3), v = new THREE.Vector3(), t = new THREE.Vector3();
  for (let k = 0; k < K; k++) {
    const u0 = Math.pow(Math.random(), 1.25) * 0.72, comp = 0.16 + Math.random() * 0.26, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()), solto = Math.random() < 0.07 ? 2.2 : 1;
    for (let i = 0; i < PT; i++) { const q = i / (PT - 1), u = Math.min(1, u0 + comp * q); curva.getPoint(u, v); curva.getTangent(u, t); const g = escala * Math.pow(Math.sin(Math.PI * Math.min(1, 0.24 + u * 0.80)), 0.8) * (1 - 0.85 * u * u) * r * (1 + (solto - 1) * q), y = Math.sin(a) * g * 1.25 - (1 - u) * 0.0012 * q, z = Math.cos(a) * g * 0.55; c.set([v.x - t.y * y, v.y + Math.abs(t.x) * y, v.z + z], (k * PT + i) * 3); }
    n.set([Math.sin(a) * 0.15, 0.45 + Math.sin(a) * 0.5, 0.75 + Math.cos(a) * 0.2], k * 3);
  }
  return tiras(c, n, PT, 0.00016);
}

// O cabelo em camadas da turma terminava onde acabava a malha, num corte reto. Aqui cada vértice sabe a que distância está da
// beirada, e a camada vai rareando até lá; de resto ela vira o fundo escuro por baixo dos fios.
function beirada(g) {
  if (g.attributes.aBeira) return; const p = g.attributes.position, x = g.index, junta = new Map(), id = new Int32Array(p.count); for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 2e5) + ',' + Math.round(p.getY(i) * 2e5) + ',' + Math.round(p.getZ(i) * 2e5); if (!junta.has(k)) junta.set(k, junta.size); id[i] = junta.get(k); }
  const lados = new Map(), viz = Array.from({ length: junta.size }, () => []), n = junta.size; for (let i = 0; i < x.count; i += 3) for (let e = 0; e < 3; e++) { const a = id[x.getX(i + e)], b = id[x.getX(i + (e + 1) % 3)], k = a < b ? a * n + b : b * n + a; lados.set(k, (lados.get(k) || 0) + 1); viz[a].push(b); viz[b].push(a); }
  const d = new Float32Array(n).fill(9); let fila = []; for (const [k, q] of lados) if (q === 1) { d[Math.floor(k / n)] = 0; d[k % n] = 0; } for (let i = 0; i < n; i++) if (!d[i]) fila.push(i); for (let r = 1; r < 4; r++) { const nova = []; for (const i of fila) for (const j of viz[i]) if (d[j] > r) { d[j] = r; nova.push(j); } fila = nova; }
  const a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = Math.min(1, d[id[i]] / 2.5); g.setAttribute('aBeira', new THREE.BufferAttribute(a, 1));
}
function camada(o, m, liga) {
  beirada(o.geometry); emenda(m, 'camada', { uLiga: liga, uPerto: LUZ.uPerto }, (s) => {
    s.vertexShader = troca(troca(s.vertexShader, '#include <common>', '#include <common>\nattribute float aBeira; varying float vBeira;'), '#include <begin_vertex>', '#include <begin_vertex>\nvBeira = aBeira;');
    s.fragmentShader = troca(troca(s.fragmentShader, '#include <common>', '#include <common>\nvarying float vBeira; uniform float uPerto;'), '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(0., .85, vBeira); diffuseColor.rgb *= mix(1., .62, uPerto);');
  });
}

// ---------- entrada ----------
// Chamado para cada malha da cabeça, depois da luz do pote. `liga` é {value: 0|1}: 0 no modo Leve.
export function realca(o, m, id, liga) {
  if (!(id in CABECAS)) return; const n = m.name || o.name || '';
  if (/body|base|skin/i.test(n) && !/eye|brow|lash|teeth/i.test(n)) pele(o, m, id, liga);
  else if (/high-poly|eye(?!b|l)/i.test(n)) olho(o, m, id, liga);
  else if (daTurma(id) && /hair_cabelo/i.test(n)) camada(o, m, liga);
  else if (o.userData.hair && CABECAS[id] && n.includes(CABECAS[id])) cabelo(o, m, CABECAS[id], liga);
}
// De longe, menos fios (eles nascem em ordem sorteada, então qualquer pedaço da lista cobre a cabeça toda).
export function densidade(k, dist) { const n = k.geometry.index.count, q = dist < 0.95 ? 1 : dist < 1.35 ? 0.55 : dist < 1.9 ? 0.3 : dist < 2.8 ? 0.18 : 0.06; k.geometry.setDrawRange(0, Math.floor(n * q / 42) * 42); }
export async function soltos(id, corta) {
  if (!CABECAS[id]) return null; const g = await fiosDe(id), k = new THREE.Mesh(g, materialFio(0xffffff, null, { claro: 1.05, corta, contorno: 1 })); k.frustumCulled = false; k.renderOrder = 4; k.userData.fios = true; return k;
}
