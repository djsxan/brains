// Mobília do cenário principal: o sofá e o posto de embarque (os botões de entrar, que são peças da cena).
// O sofá é esculpido ponto a ponto: encosto em gomos, almofadas que cedem sob o pote, braços de rolo com tachas de latão.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

const FONTE = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const suave = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });

// ---------- veludo ----------
function trama() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
  let s = 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, G = 8, grade = Array.from({ length: G * G }, r);
  const nuvem = (x, y) => { const u = x / n * G, v = y / n * G, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = (q, w) => grade[(w % G) * G + (q % G)], sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b); return (p(i, j) * (1 - sa) + p(i + 1, j) * sa) * (1 - sb) + (p(i, j + 1) * (1 - sa) + p(i + 1, j + 1) * sa) * sb; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 205 + (nuvem(x, y) - 0.5) * 46 + (r() - 0.5) * 34, i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let mats = null;
function materiais(env) {
  if (mats) return mats; const map = trama();
  const veludo = new THREE.MeshPhysicalMaterial({ color: 0x0d5a58, map, bumpMap: map, bumpScale: 0.35, roughness: 0.95, metalness: 0, sheen: 0.8, sheenRoughness: 0.42, sheenColor: new THREE.Color(0x3fb8ac), envMap: env, envMapIntensity: 0.25, vertexColors: true });
  return (mats = {
    veludo, liso: new THREE.MeshStandardMaterial({ color: 0x0a4543, roughness: 0.8 }),
    ouro: new THREE.MeshStandardMaterial({ color: 0x8f6e38, metalness: 1, roughness: 0.52, envMap: env, envMapIntensity: 0.35 }),
    laca: new THREE.MeshStandardMaterial({ color: 0x2e2118, metalness: 0.1, roughness: 0.6, envMap: env, envMapIntensity: 0.3 }),
    palco: new THREE.MeshStandardMaterial({ color: 0x4c3a2a, metalness: 0, roughness: 0.92 }), saia: new THREE.MeshStandardMaterial({ color: 0x42200f, metalness: 0, roughness: 0.85 }),
  });
}

// Liga anéis de pontos numa casca lisa e fechada. Cada ponto é [x, y, z, sombra].
function casca(aneis) {
  const M = aneis[0].length, pos = [], cor = [], uv = [], idx = [];
  const poe = ([x, y, z, s = 1]) => { pos.push(x, y, z); cor.push(s, s, s); uv.push((x + z * 0.7) * 2.6, (y + z * 0.6) * 2.6); };
  for (const a of aneis) for (const p of a) poe(p);
  for (let i = 0; i < aneis.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = a + M, d = b + M; idx.push(a, c, b, b, c, d); }
  for (const [i, vira] of [[0, true], [aneis.length - 1, false]]) { const a = aneis[i], m = [0, 0, 0, 0]; for (const p of a) for (let k = 0; k < 4; k++) m[k] += (p[k] === undefined ? 1 : p[k]) / M; const c = pos.length / 3; poe(m); for (let j = 0; j < M; j++) { const u = i * M + j, v = i * M + (j + 1) % M; if (vira) idx.push(c, u, v); else idx.push(c, v, u); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Encosto: gomos verticais que terminam em concha no alto, com o meio um pouco mais alto que as pontas.
function encosto(larg) {
  const gomos = Math.max(5, Math.round(larg / 0.125)), porGomo = 12, N = gomos * porGomo, M = 44, aneis = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = (u - 0.5) * larg, f = (u * gomos) % 1, cheio = Math.pow(Math.abs(Math.sin(Math.PI * f)), 0.55), d = Math.min(u, 1 - u) * larg, ponta = Math.sqrt(Math.max(0.0004, 1 - (1 - Math.min(1, d / 0.05)) ** 2));
    const alto = 0.27 + 0.05 * Math.cos((u - 0.5) * Math.PI) + 0.016 * cheio, fundo = 0.085, yc = -0.13 + alto / 1, anel = [];
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), sy = Math.sign(sa) * Math.abs(sa) ** 0.42, sz = Math.sign(ca) * Math.abs(ca) ** 0.62, frente = Math.max(0, ca) ** 0.5 + Math.max(0, sa) * 0.5, incl = -0.05 * (sy + 1);
      const inch = 0.034 * (cheio - 0.35) * Math.min(1, frente);
      anel.push([x, yc + sy * alto * ponta + (sa > 0.7 ? inch * 0.4 : 0), -0.27 + incl + sz * (fundo * ponta) + inch, 0.32 + 0.68 * (frente > 0.05 ? Math.pow(cheio, 0.7) : 1)]);
    }
    aneis.push(anel);
  }
  return casca(aneis);
}

// Almofada: cantos macios, costura em volta, e o meio afundado pelo peso do pote.
function almofada(w, d) {
  const g = new THREE.BoxGeometry(1, 1, 1, 30, 10, 28), p = g.attributes.position, cor = new Float32Array(p.count * 3), uv = g.attributes.uv, h = 0.13, r = 0.05;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * w, y = p.getY(i) * h, z = p.getZ(i) * d; const ix = Math.max(-w / 2 + r, Math.min(w / 2 - r, x)), iy = Math.max(-h / 2 + r, Math.min(h / 2 - r, y)), iz = Math.max(-d / 2 + r, Math.min(d / 2 - r, z)); let dx = x - ix, dy = y - iy, dz = z - iz; const l = Math.hypot(dx, dy, dz) || 1, k = l > r ? r / l : 1; x = ix + dx * k; y = iy + dy * k; z = iz + dz * k;
    const lado = 1 - Math.abs(y) / (h / 2), gordo = 0.012 * Math.sqrt(Math.max(0, lado)); x += Math.sign(x) * gordo * suave(w / 2 - 0.06, w / 2, Math.abs(x)); z += Math.sign(z) * gordo * suave(d / 2 - 0.06, d / 2, Math.abs(z));
    const rr = Math.hypot(x, z - 0), borda = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)); let s = 1;
    if (y > h * 0.2) { const sobe = 0.007 * suave(0.205, 0.265, rr) * suave(0, 0.05, borda + 0.02); y += sobe; s = 0.45 + 0.55 * suave(0.19, 0.27, rr); }
    s *= 0.5 + 0.5 * suave(-h / 2, h * 0.1, y); p.setXYZ(i, x, y, z); cor[i * 3] = cor[i * 3 + 1] = cor[i * 3 + 2] = s; uv.setXY(i, (x + z * 0.7) * 2.6, (y + z * 0.6) * 2.6);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3)); const t = g.toNonIndexed ? g : g; t.computeVertexNormals(); return t;
}
function costura(w, d, y) {
  const r = 0.045, pts = [], a = w / 2 - 0.002, b = d / 2 - 0.002; for (const [cx, cz, ini] of [[a - r, b - r, 0], [-a + r, b - r, 1], [-a + r, -b + r, 2], [a - r, -b + r, 3]]) for (let i = 0; i <= 6; i++) { const t = (ini + i / 6) * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(t) * r, y, cz + Math.sin(t) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2), 80, 0.0052, 6, true);
}

// Contorno do braço, de frente: uma parede que termina num rolo gordo virado para fora.
function contorno(lado, esc = 1) {
  const pts = [], R = 0.1, cy = 0.115, cx = 0.022; pts.push([-0.066, -0.2], [-0.066, -0.12], [-0.066, -0.04], [-0.068, 0.02]);
  for (let i = 0; i <= 26; i++) { const a = Math.PI * 1.12 - i / 26 * Math.PI * 1.36; pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
  pts.push([0.078, 0.02], [0.074, -0.04], [0.072, -0.12], [0.072, -0.2], [0.03, -0.2], [-0.03, -0.2]);
  return pts.map(([x, y]) => [lado * (x * esc + (1 - esc) * 0.01), (y + 0.02) * esc - 0.02]);
}
function braco(lado) {
  const aneis = [], base = contorno(1), zs = []; for (let i = 0; i <= 5; i++) zs.push([-0.36 + 0.03 * (1 - Math.cos(i / 5 * Math.PI / 2)), 0.72 + 0.28 * Math.sin(i / 5 * Math.PI / 2)]); for (let i = 1; i < 14; i++) zs.push([-0.33 + i / 14 * 0.63, 1]); for (let i = 0; i <= 7; i++) zs.push([0.3 + 0.03 * Math.sin(i / 7 * Math.PI / 2), 1 - 0.14 * (1 - Math.cos(i / 7 * Math.PI / 2))]);
  for (const [z, e] of zs) aneis.push(base.map(([x, y]) => { const px = 0.01 + (x - 0.01) * e, py = -0.02 + (y + 0.02) * e; return [lado * px, py, z, 0.5 + 0.5 * suave(-0.2, 0.05, py)]; }));
  if (lado > 0) aneis.reverse(); return casca(aneis);
}

// nr: lugares; passo: distância entre potes. y=0 é o tampo do assento (onde pisa o pote). pes: com pés (fileira da frente) ou direto no degrau.
export function sofa(nr, passo, env, pes = true) {
  const M = materiais(env), g = new THREE.Group(), larg = nr * passo + 0.06, meio = larg / 2;
  const poe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  poe(encosto(larg + 0.05), M.veludo, 0, 0.03, 0);
  const wA = passo - 0.006, aG = almofada(wA, 0.56), cG = costura(wA, 0.56, 0), M4 = new THREE.Matrix4();
  const alm = new THREE.InstancedMesh(aG, M.veludo, nr), c1 = new THREE.InstancedMesh(cG, M.liso, nr * 2); for (let i = 0; i < nr; i++) { const x = (i - (nr - 1) / 2) * passo; alm.setMatrixAt(i, M4.makeTranslation(x, -0.05, 0.055)); c1.setMatrixAt(i * 2, M4.makeTranslation(x, -0.004, 0.055)); c1.setMatrixAt(i * 2 + 1, M4.makeTranslation(x, -0.098, 0.055)); } alm.castShadow = alm.receiveShadow = c1.receiveShadow = true; g.add(alm, c1);
  // saia do assento: caixa estofada, filete de latão e rodapé de laca
  const saia = new RoundedBoxGeometry(larg + 0.02, 0.09, 0.6, 4, 0.028); saia.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(saia.attributes.position.count * 3).fill(0.62), 3)); poe(saia, M.veludo, 0, -0.152, 0.0);
  poe(new THREE.BoxGeometry(larg + 0.19, 0.007, 0.007), M.ouro, 0, -0.203, 0.314); poe(new RoundedBoxGeometry(larg + 0.2, 0.03, 0.63, 2, 0.008), M.laca, 0, -0.213, 0);
  const tacha = new THREE.SphereGeometry(0.0062, 10, 8), linha = contorno(1, 0.8).slice(3, 34), nT = 24, compr = [0]; for (let i = 1; i < linha.length; i++) compr.push(compr[i - 1] + Math.hypot(linha[i][0] - linha[i - 1][0], linha[i][1] - linha[i - 1][1]));
  for (const s of [-1, 1]) {
    const x = s * (meio + 0.075); poe(braco(s), M.veludo, x, 0.0, 0);
    const t = new THREE.InstancedMesh(tacha, M.ouro, nT); for (let k = 0; k < nT; k++) { const q = k / (nT - 1) * compr[compr.length - 1]; let i = 1; while (i < compr.length - 1 && compr[i] < q) i++; const f = (q - compr[i - 1]) / (compr[i] - compr[i - 1] || 1), px = linha[i - 1][0] + (linha[i][0] - linha[i - 1][0]) * f, py = linha[i - 1][1] + (linha[i][1] - linha[i - 1][1]) * f; t.setMatrixAt(k, M4.makeTranslation(s * px, py, 0.331)); } t.position.set(x, 0, 0); g.add(t);
    const flor = poe(new THREE.CylinderGeometry(0.026, 0.03, 0.012, 24), M.ouro, x + s * 0.022, 0.115, 0.334); flor.rotation.x = Math.PI / 2; const mi = poe(new THREE.SphereGeometry(0.013, 14, 10), M.laca, x + s * 0.022, 0.115, 0.342); mi.scale.z = 0.5;
  }
  if (pes) for (const s of [-1, 1]) for (const z of [-0.24, 0.25]) { const p = poe(new THREE.CylinderGeometry(0.026, 0.018, 0.036, 18), M.laca, s * (meio + 0.05), -0.245, z); p.rotation.z = s * 0.12; poe(new THREE.CylinderGeometry(0.019, 0.018, 0.012, 18), M.ouro, s * (meio + 0.052), -0.265, z); }
  return g;
}
// O praticável onde o sofá pisa: um degrau de madeira escura com borda de latão, e a parede de trás, canelada à moda art déco, que desce até o chão.
export function praticavel(larg, env, alto) {
  const M = materiais(env), g = new THREE.Group(), poe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  poe(new RoundedBoxGeometry(larg, 0.03, 0.96, 2, 0.01), M.palco, 0, -0.015, -0.14); poe(new THREE.BoxGeometry(larg - 0.02, 0.006, 0.006), M.ouro, 0, -0.012, 0.341);
  if (alto && !M.fita) {      // fita de luz escondida embaixo do degrau: lambe os gomos de cima para baixo
    const c = document.createElement('canvas'); c.width = 32; c.height = 256; const q = c.getContext('2d'), v = q.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, '#fff'); v.addColorStop(0.1, '#b9b9b9'); v.addColorStop(0.28, '#4c4c4c'); v.addColorStop(0.5, '#141414'); v.addColorStop(0.75, '#000'); q.fillStyle = v; q.fillRect(0, 0, 32, 256); const h = q.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,.75)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,.75)'); q.fillStyle = h; q.fillRect(0, 0, 32, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; M.saia.emissiveMap = t; M.saia.emissive.setRGB(0.62, 0.23, 0.07); M.saia.needsUpdate = true; M.fita = true;
  }
  if (alto) poe(new THREE.BoxGeometry(larg - 0.12, alto, 0.05), M.palco, 0, -0.05 - alto / 2, -0.42);
  if (alto) { const L = larg - 0.16, n = Math.round(L / 0.072), gomo = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, true, -Math.PI / 2, Math.PI), M.saia, n), m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) gomo.setMatrixAt(i, m4.makeScale(L / n, alto, 0.03).setPosition((i - (n - 1) / 2) * L / n, -0.05 - alto / 2, -0.395)); gomo.receiveShadow = true; gomo.frustumCulled = false; g.add(gomo); }
  return g;
}

// ---------- posto de embarque ----------
// Fora da chamada, as pílulas de entrar ficam penduradas embaixo da estante, sob o pote da pessoa
// (nome em cima; embaixo a seta, Entrar, a outra seta e o camarim). São cápsulas de vidro presas em hastes finas de latão,
// e as letras são relevo de verdade: camadas empilhadas do mesmo desenho, com lateral, que pegam a luz e a perspectiva.
function pilula(w, h, fundo = 0.022) {
  const r = h / 2 - 0.006, x = w / 2 - h / 2, s = new THREE.Shape(); s.moveTo(-x, -r); s.lineTo(x, -r); s.absarc(x, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-x, r); s.absarc(-x, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: fundo, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 5, curveSegments: 28 }); g.translate(0, 0, -fundo - 0.008); return g;
}
function contornoPilula(w, h) {
  const r = h / 2, x = w / 2 - r, pts = []; for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + i / 20 * Math.PI; pts.push(new THREE.Vector3(x + Math.cos(a) * r, Math.sin(a) * r, 0)); } for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 + i / 20 * Math.PI; pts.push(new THREE.Vector3(-x + Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const k = new THREE.CurvePath(); for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; if (pts[i].distanceTo(q) > 1e-5) k.add(new THREE.LineCurve3(pts[i], q)); } return new THREE.TubeGeometry(k, 120, 0.0032, 8, true);
}
function relevo(pai, w, h, lado, topo, aura, alto = 0.02) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 1800); c.height = Math.round(h * 1800); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const N = 9, geo = new THREE.PlaneGeometry(w, h), corpo = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: t, color: lado, roughness: 0.5, metalness: 0.3, alphaTest: 0.5 }), N), m4 = new THREE.Matrix4(); for (let i = 0; i < N; i++) corpo.setMatrixAt(i, m4.makeTranslation(0, 0, 0.001 + i / N * alto)); pai.add(corpo);
  const cara = new THREE.Mesh(geo, topo); topo.map = t; topo.transparent = true; cara.position.z = 0.001 + alto; cara.renderOrder = 3; pai.add(cara);
  // o que a letra faz no vidro: sombra embaixo das escuras, claridade em volta das acesas
  const c2 = document.createElement('canvas'); c2.width = c.width / 4 | 0; c2.height = c.height / 4 | 0; const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace;
  const mancha = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t2, color: aura.cor, transparent: true, opacity: aura.op, depthWrite: false, toneMapped: false, blending: aura.soma ? THREE.AdditiveBlending : THREE.NormalBlending })); mancha.position.set(0, aura.soma ? 0 : -0.004, 0.0006); mancha.renderOrder = 1; pai.add(mancha);
  return { c, g: c.getContext('2d'), t, topo, corpo, cara, mancha, borra() { const q = c2.getContext('2d'); q.clearRect(0, 0, c2.width, c2.height); q.filter = `blur(${aura.soma ? 5 : 2.5}px)`; q.drawImage(c, 0, 0, c2.width, c2.height); q.drawImage(c, 0, 0, c2.width, c2.height); q.filter = 'none'; t2.needsUpdate = true; } };
}
export function embarque(env) {
  const M = materiais(env), g = new THREE.Group(), console_ = new THREE.Group(), teclas = {}; g.add(console_);
  const poe = (pai, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  // penduradas por duas hastes finas de latão: a origem do grupo é onde elas se prendem
  console_.position.y = 0; const DESCE = -0.375;
  const face = new THREE.Group(); face.position.set(0, DESCE, 0.0); face.rotation.x = -0.2; console_.add(face);
  for (const s of [-1, 1]) { poe(console_, new THREE.CylinderGeometry(0.0055, 0.0055, 0.27, 12), M.ouro, s * 0.17, -0.135, -0.05); for (const y of [0.115, 0.262]) { const n = poe(face, new THREE.CylinderGeometry(0.011, 0.011, 0.02, 14), M.ouro, s * 0.17, y, -0.032); n.rotation.x = Math.PI / 2; } }
  poe(face, new THREE.CylinderGeometry(0.0045, 0.0045, 0.68, 10), M.ouro, 0, 0.115, -0.036).rotation.z = Math.PI / 2;
  const escuro = () => new THREE.MeshPhysicalMaterial({ color: 0x06090d, specularIntensity: 0.12, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.93, envMap: env, envMapIntensity: 0.16, emissive: 0x2a8f84, emissiveIntensity: 0.03 }), menta = () => new THREE.MeshPhysicalMaterial({ color: 0x3fb8a4, specularIntensity: 0.4, roughness: 0.4, metalness: 0, envMap: env, envMapIntensity: 0.35, emissive: 0x4fe0c8, emissiveIntensity: 0.2 });
  const nova = (act, x, y, w, h, mat, lado, topo, borda, aura = { cor: 0x7ff0dc, op: 0.35, soma: true }) => {
    const cap = new THREE.Group(); cap.position.set(x, y, 0); cap.userData.act = act; face.add(cap); const corpo = poe(cap, pilula(w, h), mat, 0, 0, 0); if (borda) poe(cap, contornoPilula(w, h), new THREE.MeshStandardMaterial({ color: 0x5fae9f, roughness: 0.4, metalness: 0.6, envMap: env, envMapIntensity: 0.5 }), 0, 0, -0.006).castShadow = false;
    const letra = relevo(cap, w - h * 0.4, h * 0.86, lado, topo, aura); return (teclas[act] = { cap, corpo, mat, letra, press: 0, k: 0, base: mat.emissiveIntensity });
  };
  const claro = () => new THREE.MeshStandardMaterial({ color: 0xe6fff8, roughness: 0.45, emissive: 0x9ff2e2, emissiveIntensity: 0.25 });
  const NW = 0.72, NH = 0.112, nome = nova('nome', 0, 0.262, NW, NH, escuro(), 0x8a4a12, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), true, { cor: 0xff8a2a, op: 0.75, soma: true }), placa = nome.letra.cara;
  const desenha = (t, f) => { const q = t.letra.g, c = t.letra.c; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, c.width, c.height); q.fillStyle = q.strokeStyle = '#fff'; f(q, c.width, c.height); t.letra.borra();
    // chanfro: luz na quina de cima, escuro na de baixo
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-atop'; const gr = q.createLinearGradient(0, c.height * 0.12, 0, c.height * 0.88); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#e2e2e2'); gr.addColorStop(1, '#8c8c8c'); q.fillStyle = gr; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = 'source-over'; t.letra.t.needsUpdate = true; };
  const icone = (t, d, esc, larg, cheios = []) => desenha(t, (q, w, h) => { q.translate(w / 2, h / 2); q.scale(esc, esc); q.translate(-12, -12); q.lineWidth = larg; q.lineCap = q.lineJoin = 'round'; q.stroke(new Path2D(d)); for (const [x, y] of cheios) { q.beginPath(); q.arc(x, y, 1.5, 0, 7); q.fill(); } });
  const tA = nova('ant', -0.335, 0.115, 0.112, 0.112, escuro(), 0x2c6a62, claro(), true), tP = nova('power', -0.066, 0.115, 0.4, 0.116, menta(), 0x0a4a42, new THREE.MeshPhysicalMaterial({ color: 0x06332d, roughness: 0.7, specularIntensity: 0.15 }), false, { cor: 0x05302b, op: 0.75, soma: false }), tN = nova('prox', 0.203, 0.115, 0.112, 0.112, escuro(), 0x2c6a62, claro(), true), tC = nova('look', 0.335, 0.115, 0.112, 0.112, escuro(), 0x2c6a62, claro(), true);
  // nas redondas o desenho ocupa quase o disco todo
  for (const [t, d, l, ch] of [[tA, 'M14.5 6l-6 6 6 6', 2.6], [tN, 'M9.5 6l6 6-6 6', 2.6], [tC, 'M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5-1-2 0-3s4 1 6-2c1.5-5-2-11-8-11z', 2, [[7.5, 11], [10.5, 7.2], [15, 8]]]]) icone(t, d, t === tC ? 4.6 : 5.2, l, ch);
  const estado = { nome: '', foco: false, caret: 0, erro: 0 }; let ultimo = '';
  const texto = (q, txt, w, h, px, esp) => { q.textBaseline = 'middle'; q.textAlign = 'left'; if ('letterSpacing' in q) q.letterSpacing = esp + 'px'; do { q.font = `700 ${px}px ${FONTE}`; px -= 4; } while (q.measureText(txt).width > w - 30 && px > 40); const larg = q.measureText(txt).width - esp, x0 = (w - larg) / 2; q.fillText(txt, x0, h / 2 + px * 0.06); return x0; };
  function escreve(cursor) {
    const erro = performance.now() < estado.erro, chave = [estado.nome, estado.foco && cursor, estado.caret, erro].join('|'); if (chave === ultimo) return; ultimo = chave; const vazio = !estado.nome && !estado.foco;
    desenha(nome, (q, w, h) => { const txt = (vazio ? 'seu nome' : estado.nome).toUpperCase(), x0 = texto(q, txt, w, h, 142, 9); if (estado.foco && cursor) q.fillRect(x0 + q.measureText(txt.slice(0, estado.caret)).width, h * 0.16, 9, h * 0.68); });
    nome.letra.topo.color.setRGB(...(erro ? [1.15, 0.3, 0.2] : vazio ? [0.42, 0.3, 0.17] : [1.12, 0.74, 0.34])); nome.letra.mancha.material.opacity = vazio ? 0.18 : 0.75; nome.letra.corpo.material.color.set(erro ? 0x6a1810 : vazio ? 0x3a2612 : 0x8a4a12);
  }
  const pintaTudo = () => { desenha(tP, (q, w, h) => texto(q, 'ENTRAR', w, h, 146, 14)); ultimo = ''; escreve(false); };
  pintaTudo(); if (document.fonts && document.fonts.load) document.fonts.load('700 100px "Brainshow Caps"').then(pintaTudo).catch(() => {});
  let sobre = null, foco = null;
  return {
    g, console: console_, placa, meia: [(NW - NH * 0.4) / 2, NH * 0.43], estado,
    sobre(act) { sobre = act; }, foca(act) { foco = act; }, aperta(act) { if (teclas[act]) teclas[act].press = performance.now(); },
    anda(now, t) {
      escreve(Math.floor(now / 500) % 2 === 0); const pronto = !!estado.nome.trim();
      for (const act in teclas) { const b = teclas[act], a = (now - b.press) / 240, fundo = a >= 0 && a < 1 ? Math.sin(a * Math.PI) : 0, quer = sobre === act || foco === act || (act === 'nome' && estado.foco) ? 1 : 0; b.k += (quer - b.k) * 0.2; b.cap.position.z = -0.012 * fundo + 0.006 * b.k; b.mat.emissiveIntensity = act === 'power' ? (pronto ? b.base + 0.05 * Math.sin(t * 2.4) : 0.06) + b.k * 0.2 + fundo * 0.15 : b.base + b.k * 0.22 + fundo * 0.2; }
    },
  };
}

// ---------- régua de comando ----------
// Dentro da chamada, os meus botões (microfone, som, câmera, caretas, camarim e sair) são teclas de verdade numa régua de
// metal pintado, presa na frente do degrau do sofá. A cor da tecla diz o estado: creme em repouso, vermelha cortada, âmbar ligada.
const RISCO = 'M4 3l16 18', DESENHOS = {
  mute: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8',
  deaf: 'M4 15v-3a8 8 0 0 1 16 0v3M3 16a2 2 0 0 1 4 0v2a2 2 0 0 1-4 0zM17 16a2 2 0 0 1 4 0v2a2 2 0 0 1-4 0z',
  cam: 'M5 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM15 10l6-3v10l-6-3',
  emo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 9.4l2 .8-2 .8M14.8 9.6v.8M8 14.4c2.4 1.4 5.6 1.4 8 0M12.4 15.4v1.6a1.5 1.5 0 0 0 3 0V15',
  look: 'M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5-1-2 0-3s4 1 6-2c1.5-5-2-11-8-11z' };
export function regua(env) {
  const M = materiais(env), g = new THREE.Group(), corpo = new THREE.Group(), hastes = new THREE.Group(), teclas = {}; g.add(corpo, hastes); corpo.rotation.x = -0.1;
  const plastico = (cor, r = 0.55) => new THREE.MeshStandardMaterial({ color: cor, roughness: r, metalness: 0, envMap: env, envMapIntensity: 0.25 }), poe = (pai, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  const L = 1.16, A = 0.168, PASSO = 0.148, SAIR = 0.27;
  poe(corpo, new RoundedBoxGeometry(L + 0.014, A + 0.014, 0.02, 3, 0.01), M.ouro, 0, 0, -0.012); poe(corpo, new RoundedBoxGeometry(L, A, 0.034, 4, 0.016), plastico(0x9a8868, 0.68), 0, 0, 0); poe(corpo, new RoundedBoxGeometry(L - 0.05, A - 0.034, 0.012, 3, 0.006), plastico(0x3a2a1c, 0.8), 0, 0, 0.0165);
  const cabo = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 10); for (const s of [-1, 1]) poe(hastes, cabo, M.ouro, s * (L / 2 - 0.12), 0, -0.02);
  const nova = (act, x, w) => {
    const cap = new THREE.Group(); cap.position.set(x, 0, 0.022); cap.userData.act = act; corpo.add(cap);
    const mat = plastico(0xa99a7c, 0.5), c = document.createElement('canvas'); c.width = Math.round(w * 1700); c.height = 200; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    poe(cap, new RoundedBoxGeometry(w, 0.118, 0.034, 5, 0.014), mat, 0, 0, 0.012);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.118), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); face.position.z = 0.0302; face.renderOrder = 2; cap.add(face);
    const alvo = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, A, 0.05), new THREE.MeshBasicMaterial({ visible: false })); alvo.position.z = 0.02; cap.add(alvo);      // área de toque, maior que a tecla
    return (teclas[act] = { cap, mat, c, t, k: 0, press: 0, estado: null, cor: new THREE.Color(), quer: new THREE.Color(), brilho: 0 });
  };
  const x0 = -L / 2 + 0.107; ['mute', 'deaf', 'cam', 'emo', 'look'].forEach((a, i) => nova(a, x0 + i * PASSO, 0.118)); nova('power', L / 2 - 0.044 - SAIR / 2, SAIR);
  function pinta(act) {
    const b = teclas[act], q = b.c.getContext('2d'), w = b.c.width, h = b.c.height, e = b.estado || {}, fora = !!e.off, on = !!e.on, sair = act === 'power';
    q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, w, h); q.fillStyle = q.strokeStyle = fora || sair ? '#fff0d8' : '#2a170a';
    if (sair) { q.textAlign = 'center'; q.textBaseline = 'middle'; if ('letterSpacing' in q) q.letterSpacing = '10px'; q.font = `700 118px ${FONTE}`; q.fillText('SAIR', w / 2 + 5, h / 2 + 8); }
    else { q.translate(w / 2, h / 2); q.scale(5.9, 5.9); q.translate(-12, -12); q.lineWidth = 1.9; q.lineCap = q.lineJoin = 'round'; q.stroke(new Path2D(DESENHOS[act] + (e.risco ? RISCO : ''))); if (act === 'look') for (const [x, y] of [[7.5, 11], [10.5, 7.2], [15, 7.8]]) { q.beginPath(); q.arc(x, y, 1.3, 0, 7); q.fill(); } }
    b.t.needsUpdate = true; b.quer.setHex(sair ? 0x9c2a12 : fora ? 0xb02a16 : on ? 0xd8932a : 0xa99a7c); b.brilho = fora ? 0.16 : on ? 0.28 : 0; if (!b.pronta) { b.cor.copy(b.quer); b.pronta = true; }
  }
  const tudo = () => { for (const a in teclas) pinta(a); }; tudo(); if (document.fonts && document.fonts.load) document.fonts.load('700 100px "Brainshow Caps"').then(tudo).catch(() => {});
  let sobre = null, foco = null;
  return {
    g, corpo, teclas, L, A,
    prende(comp) { hastes.visible = comp > 0; for (const m of hastes.children) { m.scale.y = Math.max(0.001, comp); m.position.y = A / 2 + comp / 2; } },
    estado(act, e) { const b = teclas[act]; if (!b || (b.estado && b.estado.off === e.off && b.estado.on === e.on && b.estado.risco === e.risco)) return; b.estado = e; pinta(act); },
    sobre(a) { sobre = a; }, foca(a) { foco = a; }, aperta(a) { if (teclas[a]) teclas[a].press = performance.now(); },
    anda(now, dt) { for (const a in teclas) { const b = teclas[a], u = (now - b.press) / 260, f = u >= 0 && u < 1 ? Math.sin(u * Math.PI) : 0, q = sobre === a || foco === a ? 1 : 0; b.k += (q - b.k) * Math.min(1, dt * 12); b.cor.lerp(b.quer, Math.min(1, dt * 12)); b.mat.color.copy(b.cor).multiplyScalar(1 + 0.22 * b.k); b.mat.emissive.copy(b.cor); b.mat.emissiveIntensity = b.brilho + 0.12 * b.k; b.cap.position.z = 0.022 - 0.016 * f - (b.estado && b.estado.on ? 0.006 : 0); } },
  };
}
