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
    laca: new THREE.MeshStandardMaterial({ color: 0x0d0f13, metalness: 0.15, roughness: 0.6, envMap: env, envMapIntensity: 0.3 }),
    palco: new THREE.MeshStandardMaterial({ color: 0x0b0c0f, metalness: 0, roughness: 1 }),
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
// O praticável onde o sofá pisa: um degrau de laca com borda de latão, e a parede de trás que desce até o chão.
export function praticavel(larg, env, alto) {
  const M = materiais(env), g = new THREE.Group(), poe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  poe(new RoundedBoxGeometry(larg, 0.03, 0.96, 2, 0.01), M.palco, 0, -0.015, -0.14); poe(new THREE.BoxGeometry(larg - 0.02, 0.006, 0.006), M.ouro, 0, -0.012, 0.341);
  if (alto) poe(new THREE.BoxGeometry(larg - 0.12, alto, 0.05), M.palco, 0, -0.05 - alto / 2, -0.42);
  return g;
}

// ---------- posto de embarque ----------
// Fora da chamada, a mesa traz isto em vez do painel: um prato giratório com o pote da pessoa, uma tecla de cada lado para trocar
// de cabeça, e um console com a plaquinha do nome, o camarim e o botão de entrar. São peças da cena: acendem e afundam.
const DESENHO = { ant: (g, s) => { g.moveTo(s * 0.12, -s * 0.3); g.lineTo(-s * 0.18, 0); g.lineTo(s * 0.12, s * 0.3); }, prox: (g, s) => { g.moveTo(-s * 0.12, -s * 0.3); g.lineTo(s * 0.18, 0); g.lineTo(-s * 0.12, s * 0.3); } };
export function embarque(env) {
  const M = materiais(env), g = new THREE.Group(), prato = new THREE.Group(), console_ = new THREE.Group(), teclas = {}; g.add(prato, console_);
  const poe = (pai, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; };
  // prato
  poe(prato, new THREE.CylinderGeometry(0.2, 0.215, 0.022, 64), M.laca, 0, 0.011, 0); const aro = poe(prato, new THREE.TorusGeometry(0.2, 0.004, 10, 72), M.ouro, 0, 0.022, 0); aro.rotation.x = Math.PI / 2;
  const halo = poe(prato, new THREE.TorusGeometry(0.183, 0.0028, 8, 72), luz(0.3, 1.5, 1.3), 0, 0.0235, 0); halo.rotation.x = Math.PI / 2; halo.castShadow = false;
  // tecla redonda (troca de cabeça) e tecla larga (camarim, entrar)
  const nova = (pai, act, x, y, z, w, h, redonda) => {
    const b = new THREE.Group(); b.position.set(x, y, z); pai.add(b); const cap = new THREE.Group(); cap.userData.act = act; b.add(cap);
    if (redonda) { const a = poe(b, new THREE.TorusGeometry(w / 2 + 0.004, 0.006, 10, 40), M.ouro, 0, 0, 0.004); a.castShadow = false; const c = poe(cap, new THREE.CylinderGeometry(w / 2 - 0.002, w / 2, 0.026, 40), M.laca, 0, 0, 0.012); c.rotation.x = Math.PI / 2; }
    else { poe(b, new RoundedBoxGeometry(w + 0.022, h + 0.022, 0.012, 3, 0.006), M.ouro, 0, 0, 0); poe(cap, new RoundedBoxGeometry(w, h, 0.034, 4, 0.012), M.laca, 0, 0, 0.012); }
    const s = tela(Math.round(w * 1000), Math.round(h * 1000)), mat = new THREE.MeshBasicMaterial({ map: s.t, transparent: true, toneMapped: false }), f = new THREE.Mesh(redonda ? new THREE.CircleGeometry(w / 2 - 0.004, 40) : new THREE.PlaneGeometry(w - 0.012, h - 0.012), mat); f.position.z = redonda ? 0.0258 : 0.0296; cap.add(f);
    const alvo = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.04, h + 0.04), new THREE.MeshBasicMaterial({ visible: false })); alvo.position.z = 0.032; cap.add(alvo);      // área de toque um pouco maior que a tecla
    return (teclas[act] = { cap, s, mat, press: 0, k: 0, base: act === 'power' ? 0.84 : 0.72 });
  };
  for (const [act, s] of [['ant', -1], ['prox', 1]]) {
    const pe = poe(prato, new RoundedBoxGeometry(0.13, 0.05, 0.11, 3, 0.02), M.laca, s * 0.3, 0.025, 0.08), inc = new THREE.Group(); pe.castShadow = true; inc.position.set(s * 0.3, 0.082, 0.1); inc.rotation.x = -0.35; prato.add(inc); poe(inc, new RoundedBoxGeometry(0.13, 0.13, 0.03, 3, 0.014), M.laca, 0, 0, -0.014);
    const t = nova(inc, act, 0, 0, 0.002, 0.1, 0.1, true), q = t.s.g; q.fillStyle = '#0c2a2a'; q.fillRect(0, 0, 100, 100); q.translate(50, 50); q.strokeStyle = '#8ff5e2'; q.lineWidth = 9; q.lineCap = q.lineJoin = 'round'; q.beginPath(); DESENHO[act](q, 84); q.stroke(); t.s.t.needsUpdate = true;
  }
  // console
  const W = 0.98; poe(console_, new RoundedBoxGeometry(W, 0.05, 0.34, 3, 0.02), M.laca, 0, 0.025, 0.04); const face = new THREE.Group(); face.position.set(0, 0.165, 0.075); face.rotation.x = -0.34; console_.add(face);
  poe(face, new RoundedBoxGeometry(W, 0.31, 0.06, 4, 0.024), M.laca, 0, 0, -0.03); for (const y of [-0.147, 0.147]) poe(face, new THREE.BoxGeometry(W - 0.08, 0.004, 0.004), M.ouro, 0, y, 0.001);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const p = poe(face, new THREE.SphereGeometry(0.0075, 12, 8), M.ouro, sx * (W / 2 - 0.022), sy * 0.128, 0); p.scale.z = 0.5; }
  for (const s of [-1, 1]) poe(console_, new RoundedBoxGeometry(0.03, 0.27, 0.3, 3, 0.012), M.ouro, s * (W / 2 + 0.008), 0.12, 0.02).scale.set(0.6, 0.86, 0.9);
  const visor = tela(1720, 216), placa = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.108), new THREE.MeshBasicMaterial({ map: visor.t, toneMapped: false })); poe(face, new RoundedBoxGeometry(0.885, 0.132, 0.014, 3, 0.006), M.ouro, 0, 0.066, 0.0); placa.position.set(0, 0.066, 0.0085); placa.userData.act = 'nome'; face.add(placa);
  const tC = nova(face, 'look', -0.29, -0.068, 0.002, 0.28, 0.108), tP = nova(face, 'power', 0.147, -0.068, 0.002, 0.552, 0.108);
  const rotulo = (t, texto, fundo1, fundo2, tinta, px) => { const { c, g: q } = t.s, gr = q.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, fundo1); gr.addColorStop(1, fundo2); q.fillStyle = gr; q.beginPath(); q.roundRect(0, 0, c.width, c.height, 14); q.fill(); q.fillStyle = tinta; q.textAlign = 'center'; q.textBaseline = 'middle'; if ('letterSpacing' in q) q.letterSpacing = '6px'; do { q.font = `700 ${px}px ${FONTE}`; px -= 3; } while (q.measureText(texto).width > c.width - 44 && px > 24); q.fillText(texto, c.width / 2 + 3, c.height / 2 + 5); t.s.t.needsUpdate = true; };
  const estado = { nome: '', foco: false, caret: 0, erro: 0, pronto: false }; let ultimo = '';
  function escreve(cursor) {
    const erro = performance.now() < estado.erro, chave = [estado.nome, estado.foco && cursor, estado.caret, erro].join('|'); if (chave === ultimo) return; ultimo = chave;
    const { c, g: q } = visor, H = c.height; q.fillStyle = erro ? '#2a0806' : '#120a03'; q.fillRect(0, 0, c.width, H); q.fillStyle = 'rgba(255,170,70,.05)'; for (let x = 0; x < c.width; x += 8) q.fillRect(x, 0, 2, H);
    q.textBaseline = 'middle'; q.textAlign = 'left'; if ('letterSpacing' in q) q.letterSpacing = '8px'; const vazio = !estado.nome && !estado.foco, txt = (vazio ? 'escreva seu nome' : estado.nome).toUpperCase(); let px = 150; do { q.font = `700 ${px}px ${FONTE}`; px -= 6; } while (q.measureText(txt).width > c.width - 130 && px > 60);
    const w = q.measureText(txt).width, x0 = (c.width - w) / 2; q.shadowColor = erro ? '#ff4030' : '#ff9a2e'; q.shadowBlur = vazio ? 0 : 20; q.fillStyle = erro ? '#ff8a78' : vazio ? '#8a5c28' : '#ffc46a'; q.fillText(txt, x0, H / 2 + 9);
    if (estado.foco && cursor) { const xc = x0 + q.measureText(txt.slice(0, estado.caret)).width; q.fillRect(xc, 40, 9, H - 80); } q.shadowBlur = 0; visor.t.needsUpdate = true;
  }
  const pintaTudo = () => { rotulo(tC, 'CAMARIM', '#3a2a12', '#241806', '#f2cf8e', 62); rotulo(tP, 'ENTRAR NA CHAMADA', '#a9fbeb', '#4fd9c0', '#04241f', 74); ultimo = ''; escreve(false); };
  pintaTudo(); if (document.fonts && document.fonts.load) document.fonts.load('700 100px "Brainshow Caps"').then(pintaTudo).catch(() => {});
  let sobre = null, foco = null;
  return {
    g, prato, console: console_, placa, estado,
    sobre(act) { sobre = act; }, foca(act) { foco = act; }, aperta(act) { if (teclas[act]) teclas[act].press = performance.now(); },
    anda(now, t) {
      escreve(Math.floor(now / 500) % 2 === 0);
      for (const act in teclas) { const b = teclas[act], a = (now - b.press) / 240, fundo = a >= 0 && a < 1 ? Math.sin(a * Math.PI) : 0, quer = sobre === act || foco === act ? 1 : 0; b.k += (quer - b.k) * 0.2; b.cap.position.z = -0.014 * fundo; const pulsa = act === 'power' && estado.nome.trim() ? 0.05 * Math.sin(t * 2.4) : 0, v = (act === 'power' && !estado.nome.trim() ? 0.5 : b.base) + b.k * 0.2 + pulsa + fundo * 0.15; b.mat.color.setScalar(v); }
    },
  };
}
