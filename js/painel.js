// O painel de comando: uma peça só na frente do balcão, com tudo o que a sala faz. Desenho próprio, art déco de cabine:
// esmalte azul-petróleo com um sol gravado, molduras de latão e, no centro, o mostrador do programa. O mostrador é o relógio
// da sala (ponteiros de verdade); o botão vermelho começa e encerra o programa; os dez raios de latão em volta são as teclas
// dos efeitos sonoros; e o anel de luzinhas acompanha a voz mais alta. Dos lados, quatro instrumentos vivos: a gaveta de
// arquivos, o monitor do chat, a tela de transmitir e o ponteiro da música.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { frame, panel, canvasTex, lathe } from './objetos.js?v=0.57.0';

const FONTE = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const basico = (o) => new THREE.MeshBasicMaterial(Object.assign({ toneMapped: false }, o));
let M = null;
function materiais(env) {
  if (M) return M; const S = (o) => new THREE.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 0.9 }, o)), P = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ envMap: env, envMapIntensity: 0.4 }, o));
  return (M = {
    latao: S({ color: 0xb98f4c, metalness: 1, roughness: 0.24, envMapIntensity: 0.85 }), latao2: S({ color: 0x7a5626, metalness: 1, roughness: 0.4, envMapIntensity: 0.7 }), escuro: S({ color: 0x120c08, roughness: 0.8, envMapIntensity: 0.1 }),
    creme: S({ color: 0xb3a27e, roughness: 0.55, envMapIntensity: 0.35, emissive: 0xb3a27e, emissiveIntensity: 0.22 }), laranja: P({ color: 0x9a3a0e, roughness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 0.4 }), vidro: P({ color: 0x000000, roughness: 0.06, metalness: 0, envMapIntensity: 1.5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), vermelho: P({ color: 0x8e0f08, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.6, emissive: 0xff2a14, emissiveIntensity: 0.06 }),
    ponteiro: basico({ color: 0xffe9c2 }), segundo: basico({ color: 0xff6a2a }) });
}
// contorno de cantos redondos a partir de uma lista de pontos
function contorno(pts, r) {
  const s = new THREE.Shape(), n = pts.length, V = pts.map(([x, y]) => new THREE.Vector2(x, y));
  for (let i = 0; i < n; i++) { const a = V[(i + n - 1) % n], b = V[i], c = V[(i + 1) % n], la = Math.min(r, a.distanceTo(b) / 2), lc = Math.min(r, c.distanceTo(b) / 2), p = b.clone().lerp(a, la / a.distanceTo(b)), q = b.clone().lerp(c, lc / c.distanceTo(b)); if (i) s.lineTo(p.x, p.y); else s.moveTo(p.x, p.y); s.quadraticCurveTo(b.x, b.y, q.x, q.y); }
  s.closePath(); return s;
}
const extr = (s, d, b) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 10 });

export function painel(env, fxs, { retrato = false, regua = true } = {}) {
  materiais(env);
  const g = new THREE.Group(), e = retrato ? 1.45 : 1, A = retrato ? 0.37 : 0.565, B = retrato ? 0.84 : 0.935, D = retrato ? 0.05 : 0.045, H = retrato ? 0.94 : regua ? 0.475 : 0.39, cy = retrato ? -0.335 : -0.22;
  const alvos = [], pecas = {}; const poe = (pai, geo, mat, x, y, z, sombra) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sombra) m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  // ---- corpo em degraus: latão, esmalte, filete, esmalte ----
  const W = B * 2, K = 1024, cv = canvasTex(Math.round(W * K), Math.round(H * K)), q = cv.g, cw = cv.c.width, ch = cv.c.height, X0 = cw / 2, Y0 = -cy * K;
  { q.fillStyle = '#1f5a68'; q.fillRect(0, 0, cw, ch); q.save(); q.translate(X0, Y0);      // sol gravado: gomos em dois tons e fios de ouro que nascem no mostrador
    const n = 44; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; if (i % 2) { q.fillStyle = 'rgba(8,30,36,.42)'; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * 2600, Math.sin(a) * 2600); q.lineTo(Math.cos(b) * 2600, Math.sin(b) * 2600); q.fill(); } q.strokeStyle = `rgba(214,168,88,${i % 4 ? 0.16 : 0.5})`; q.lineWidth = i % 4 ? 2 : 3; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * 2600, Math.sin(a) * 2600); q.stroke(); } q.restore();
    let s = 91; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;      // tinta usada: manchas, riscos e quinas gastas
    for (let i = 0; i < 70; i++) { const x = r() * cw, y = r() * ch, R = 40 + r() * 190, gr = q.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, r() < 0.6 ? 'rgba(4,14,18,.16)' : 'rgba(120,190,196,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(x - R, y - R, 2 * R, 2 * R); }
    for (let i = 0; i < 90; i++) { q.strokeStyle = r() < 0.5 ? 'rgba(190,225,225,.10)' : 'rgba(4,12,14,.22)'; q.lineWidth = 0.6 + r() * 1.4; const x = r() * cw, y = r() * ch, L = 10 + r() * 70, a = r() * 6.3; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); q.stroke(); } cv.t.needsUpdate = true; }
  // O casco é uma superfície curva: beirada redonda, face abaulada e as pontas vindo para a frente, como numa cabine.
  const T0 = 0.085, LAB = 0.052, R = 0.085, CURVA = retrato ? 0.05 : 0.13, circ = (d) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, Math.max(0, d))) ** 2));
  const quina = (x) => { const d = Math.abs(x) - (B - R); return d > 0 ? R - Math.sqrt(Math.max(0, R * R - d * d)) : 0; }, passo = (x) => { const k = Math.min(1, Math.max(0, (Math.abs(x) - A) / 0.05)); return D * k * k * (3 - 2 * k); };
  const topo = (x) => -passo(x) - quina(x), fundo = (x) => -H + quina(x), curva = (x) => CURVA * x * x;
  const face0 = (x, y) => { const a = topo(x), b = fundo(x), w2 = (a - b) / 2, v = w2 > 1e-4 ? (y - (a + b) / 2) / w2 : 1; return T0 * circ((B - Math.abs(x)) / LAB) * circ((w2 * (1 - Math.abs(v))) / LAB) + 0.014 * (1 - v * v); }, sup = (x, y) => face0(x, y) + curva(x);
  const casco = () => { const nx = 200, ny = 56, P = [], U = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const s = (i / nx) * 2 - 1, x = B * 0.99995 * (0.55 * s + 0.45 * Math.sin(s * Math.PI / 2)), v = Math.sin(((j / ny) * 2 - 1) * Math.PI / 2), a = topo(x), b = fundo(x), y = (a + b) / 2 + (a - b) / 2 * v; P.push(x, y, sup(x, y)); U.push((x + B) / W, 1 + y / H); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e2 = d + 1; I.push(a, b, d, b, e2, d); } const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g3.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g3.setIndex(I); g3.computeVertexNormals(); return g3; };
  const esmalte = new THREE.MeshPhysicalMaterial({ map: cv.t, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.09, envMap: env, envMapIntensity: 0.62 }); poe(g, casco(), esmalte, 0, 0, 0, true);
  // cordões de latão: um grosso no contorno, um fino por dentro
  const cordao = (o, r, dz, n = 260) => { const V = [], xs = []; for (let i = 0; i <= n; i++) xs.push((B - o) * Math.sin((i / n * 2 - 1) * Math.PI / 2)); const f = (B - o) / B; for (const x of xs) V.push(new THREE.Vector3(x, topo(x / f) - o, 0)); for (const x of xs.slice(0, -1).reverse()) V.push(new THREE.Vector3(x, fundo(x / f) + o, 0)); V.pop(); const L = []; for (const p of V) if (!L.length || p.distanceTo(L[L.length - 1]) > 0.004) L.push(p); for (const p of L) p.z = o ? sup(p.x, p.y) + dz : curva(p.x) + dz; return poe(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L, true, 'centripetal'), 420, r, 10, true), M.latao, 0, 0, 0, !o); };
  cordao(0, 0.013, 0.012); cordao(0.046, 0.0034, 0);
  const F = sup(0, cy) - 0.002, giro0 = (x) => -Math.atan(2 * CURVA * x);
  for (const s of [-1, 1]) for (const y of [-D - 0.075, -H + 0.075]) { const p = poe(g, new THREE.SphereGeometry(0.0095, 20, 10, 0, 6.3, 0, 1.5), M.latao, s * (B - 0.075), y, sup(B - 0.075, y) - 0.003, true); p.rotation.x = Math.PI / 2; }

  // ---- mostrador do programa ----
  const dial = new THREE.Group(); dial.position.set(0, cy, F); dial.scale.set(e, e, e * 1.9); g.add(dial);
  poe(dial, lathe([[0, 0], [0.196, 0], [0.196, 0.004], [0.19, 0.007], [0, 0.007]], 72), M.escuro, 0, 0, 0).rotation.x = Math.PI / 2;
  const raios = (fxs || []).slice(0, 10).map((fx, i, l) => { const c = Math.PI * (0.9 - 0.8 * (i + 0.5) / l.length), m = Math.PI * 0.8 / l.length / 2 * 0.62, r1 = 0.171, r2 = i % 2 ? 0.205 : 0.219, s = new THREE.Shape(); s.moveTo(Math.cos(c - m) * r1, Math.sin(c - m) * r1); s.lineTo(Math.cos(c - m * 0.92) * r2, Math.sin(c - m * 0.92) * r2); s.quadraticCurveTo(Math.cos(c) * (r2 + 0.007), Math.sin(c) * (r2 + 0.007), Math.cos(c + m * 0.92) * r2, Math.sin(c + m * 0.92) * r2); s.lineTo(Math.cos(c + m) * r1, Math.sin(c + m) * r1); s.closePath();
    const mat = M.latao.clone(); mat.emissive.setHex(0xff9a2e); mat.emissiveIntensity = 0; const k = poe(dial, extr(s, 0.012, 0.0025), mat, 0, 0, 0.006, true); k.userData = { act: 'sfx:' + fx.id, tip: fx.nome + ' (tecla ' + ((i + 1) % 10) + ')', press: 0, prop: 'mesa' }; if (!retrato) alvos.push(k); return k; });
  // sem tecla embaixo: raios fixos mais finos fecham o sol
  for (let i = 0; i < 9; i++) { const a = Math.PI * (1.14 + 0.72 * i / 8), r = poe(dial, new RoundedBoxGeometry(0.018, 0.006, 0.008, 2, 0.002), M.latao2, Math.cos(a) * 0.182, Math.sin(a) * 0.182, 0.008); r.rotation.z = a; }
  poe(dial, lathe([[0.139, 0.004], [0.169, 0.004], [0.17, 0.012], [0.166, 0.02], [0.159, 0.023], [0.1575, 0.018], [0.1505, 0.018], [0.149, 0.023], [0.144, 0.022], [0.139, 0.012]], 90), M.latao, 0, 0, 0, true).rotation.x = Math.PI / 2;
  const N = 44, leds = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0034, 12), basico({}), N), m4 = new THREE.Matrix4(), cor = new THREE.Color(0.05, 0.03, 0.015); for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + (i + 0.5) / N * Math.PI * 2; leds.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * 0.154, Math.sin(a) * 0.154, 0.0195)); leds.setColorAt(i, cor); } leds.frustumCulled = false; dial.add(leds);
  const fc = canvasTex(640, 640), face = poe(dial, new THREE.CircleGeometry(0.1405, 72), basico({ map: fc.t }), 0, 0, 0.0085);
  const mao = (l1, l2, w, mat, z) => { const h = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-w / 2, l1); s.lineTo(w / 2, l1); s.lineTo(w * 0.34, l2 - w); s.lineTo(0, l2); s.lineTo(-w * 0.34, l2 - w); s.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat); h.add(m); h.position.z = z; dial.add(h); return h; };
  const hh = mao(0.066, 0.106, 0.013, M.ponteiro, 0.0125), hm = mao(0.066, 0.13, 0.008, M.ponteiro, 0.0135), hs = mao(0.066, 0.136, 0.003, M.segundo, 0.0145);
  poe(dial, lathe([[0, 0.006], [0.083, 0.006], [0.083, 0.018], [0.079, 0.026], [0.0725, 0.0275], [0.071, 0.02], [0, 0.02]], 72), M.latao, 0, 0, 0, true).rotation.x = Math.PI / 2;
  const go = new THREE.Group(); dial.add(go); const dv = M.vermelho.clone(), dome = poe(go, lathe([[0.069, 0.016], [0.0695, 0.034], [0.066, 0.042], [0.056, 0.049], [0.038, 0.0535], [0, 0.0555]], 72), dv, 0, 0, 0, true); dome.rotation.x = Math.PI / 2; dome.userData = { act: 'show', tip: 'Começar o programa', press: 0, prop: 'mesa' }; alvos.push(dome);
  const tt = canvasTex(512, 160), texto = poe(go, new THREE.PlaneGeometry(0.132, 0.132 * 160 / 512), basico({ map: tt.t, transparent: true, depthWrite: false }), 0, -0.013, 0.057); texto.renderOrder = 3;

  // ---- os quatro instrumentos ----
  const w = 0.284, h = 0.164, mw = 0.334, mh = 0.214, rot = [], pos = retrato ? { chat: [-0.565, -0.245], tv: [0.565, -0.245], caixa: [-0.565, -0.665], radio: [0.565, -0.665] } : { chat: [-0.392, -0.137], tv: [0.392, -0.137], caixa: [-0.742, -0.172], radio: [0.742, -0.172] };
  const peca = (k, act, nome, tip) => {
    const p = new THREE.Group(); const z0 = sup(pos[k][0], pos[k][1]) + 0.004; p.position.set(pos[k][0], pos[k][1], z0); p.rotation.y = giro0(pos[k][0]); p.scale.setScalar(e); g.add(p); pecas[k] = { g: p, k: 0, e, z0 };
    { const f = frame(p, mw, mh, 0.044, w, h, 0.024, 0.034, 0.0105, M.latao, 0, 0, -0.018); f.castShadow = f.receiveShadow = true; } frame(p, w + 0.012, h + 0.012, 0.026, w - 0.008, h - 0.008, 0.02, 0.012, 0.002, M.escuro, 0, 0, 0.002);
    if (k !== 'caixa') { const vg = new THREE.PlaneGeometry(w + 0.004, h + 0.004, 24, 16), a = vg.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getX(i) / (w / 2), v = a.getY(i) / (h / 2); a.setZ(i, 0.015 * Math.max(0, 1 - u * u) ** 0.7 * Math.max(0, 1 - v * v) ** 0.7); } vg.computeVertexNormals(); const v = poe(p, vg, M.vidro, 0, 0, 0.0135); v.renderOrder = 4; } panel(p, w, h, 0.022, basico({ color: 0x050403 }), 0, 0, 0.0035);
    const alvo = new THREE.Mesh(new THREE.BoxGeometry(mw, mh + 0.05, 0.03), new THREE.MeshBasicMaterial({ visible: false })); alvo.position.set(0, -0.025, 0.01); alvo.userData = { act, tip, prop: k, modulo: true }; p.add(alvo); alvos.push(alvo);
    // plaquinha de máquina
    const lt = canvasTex(512, 120), lm = poe(p, new RoundedBoxGeometry(0.178, 0.042, 0.008, 3, 0.004), M.latao, 0, -0.13, 0.004, true); rot.push([lt, nome]); const f = poe(lm, new THREE.PlaneGeometry(0.1745, 0.0385), new THREE.MeshStandardMaterial({ map: lt.t, emissiveMap: lt.t, emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.3, envMap: env, envMapIntensity: 0.5, transparent: true }), 0, 0, 0.0044); f.renderOrder = 1; return p;
  };
  // chat
  const chat = peca('chat', 'chat', 'CHAT', 'Chat'), ct = canvasTex(640, 372), cmat = basico({ map: ct.t }); panel(chat, w - 0.004, h - 0.004, 0.021, cmat, 0, 0, 0.0045);
  // tela
  const tv = peca('tv', 'tv', 'TELA', 'Transmitir a tela'), sw = w - 0.004, sh = sw * 9 / 16, tmat = basico({ color: 0xffffff }), tela = panel(tv, sw, sh, 0.018, tmat, 0, 0, 0.0045); const luzT = poe(tv, new THREE.CircleGeometry(0.0045, 16), basico({ color: 0x3a0f0a }), 0.143, 0.083, 0.021);
  // música: ponteiro sobre escala, aceso por trás
  const mus = peca('radio', 'radio', 'MÚSICA', 'Música'), gt = canvasTex(640, 372), gmat = basico({ map: gt.t }); { const c = gt.g, gr = c.createRadialGradient(320, 372, 30, 320, 372, 400); gr.addColorStop(0, '#ffcf86'); gr.addColorStop(0.55, '#c8792a'); gr.addColorStop(1, '#4a230c'); c.fillStyle = gr; c.fillRect(0, 0, 640, 372); c.translate(320, 356); c.lineCap = 'round'; c.strokeStyle = '#2a1206'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 262, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); for (let i = 0; i <= 24; i++) { const a = Math.PI * (1.1 + 0.8 * i / 24), b = i % 6 === 0; c.lineWidth = b ? 9 : 4; c.beginPath(); c.moveTo(Math.cos(a) * 274, Math.sin(a) * 274); c.lineTo(Math.cos(a) * (b ? 316 : 296), Math.sin(a) * (b ? 316 : 296)); c.stroke(); } gt.t.needsUpdate = true; }
  panel(mus, w - 0.004, h - 0.004, 0.021, gmat, 0, 0, 0.0045); const ag = new THREE.Group(); ag.position.set(0, -0.076, 0.007); poe(ag, new THREE.PlaneGeometry(0.0045, 0.128), basico({ color: 0xc2260e }), 0, 0.064, 0); mus.add(ag); const cubo = poe(mus, new THREE.CylinderGeometry(0.021, 0.024, 0.016, 32, 1, false, 0, Math.PI), M.latao, 0, -0.08, 0.008, true); cubo.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  // arquivos: gaveta com pastas
  const arq = peca('caixa', 'caixa', 'ARQUIVOS', 'Arquivos'), pastas = []; for (let i = 0; i < 5; i++) { const c = [0x8a6a34, 0x9c7a3e, 0xae8a4a, 0xbd9a58, 0xcbab6a][i], m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, emissive: 0xff8a3a, emissiveIntensity: 0 }), pw = 0.19 + i * 0.012, p = new THREE.Group(); panel(p, pw, 0.1, 0.006, m, 0, 0, 0).castShadow = true; panel(p, 0.05, 0.018, 0.005, m, -0.056 + i * 0.028, 0.055, 0); p.position.set(0, 0.026 - i * 0.012, 0.0055 + i * 0.0022); arq.add(p); pastas.push({ g: p, m, y: p.position.y }); }
  const gav = new THREE.Group(); gav.position.set(0, -0.046, 0.019); arq.add(gav); poe(gav, new RoundedBoxGeometry(w - 0.012, 0.068, 0.012, 3, 0.006), M.laranja, 0, 0, 0, true); frame(gav, 0.1, 0.03, 0.005, 0.09, 0.02, 0.003, 0.003, 0.001, M.latao, 0, 0.012, 0.006); panel(gav, 0.09, 0.02, 0.002, M.creme, 0, 0.012, 0.0068); const puxa = poe(gav, new THREE.CapsuleGeometry(0.0055, 0.06, 6, 14), M.latao, 0, -0.018, 0.012, true); puxa.rotation.z = Math.PI / 2;
  // em pé sobra lugar entre os dois de baixo: hora em algarismos
  let hd = null; if (retrato) { hd = canvasTex(512, 200); frame(g, 0.44, 0.2, 0.03, 0.4, 0.16, 0.02, 0.012, 0.004, M.latao, 0, -0.735, F); panel(g, 0.404, 0.164, 0.02, basico({ map: hd.t }), 0, -0.735, F + 0.004); }

  // ---- pinturas ----
  let fonteOk = false, chave = '', chChat = '', chTxt = '';
  const letra = (c, px) => { c.font = `700 ${px}px ${FONTE}`; };
  function pintaRotulos() { for (const [t, nome] of rot) { const c = t.g; c.clearRect(0, 0, 512, 120); c.fillStyle = '#150d09'; c.beginPath(); c.roundRect(4, 4, 504, 112, 12); c.fill(); c.strokeStyle = 'rgba(200,146,70,.55)'; c.lineWidth = 3; c.beginPath(); c.roundRect(14, 14, 484, 92, 8); c.stroke(); c.fillStyle = '#ffcb82'; c.textAlign = 'center'; c.textBaseline = 'middle'; if ('letterSpacing' in c) c.letterSpacing = '12px'; letra(c, 88); c.fillText(nome, 262, 66); t.t.needsUpdate = true; } }
  function pintaFace(txt) {
    const c = fc.g, R = 320; c.setTransform(1, 0, 0, 1, 0, 0); const gr = c.createRadialGradient(R, R, 60, R, R, R); gr.addColorStop(0, '#4a2a10'); gr.addColorStop(0.7, '#24130a'); gr.addColorStop(1, '#0d0704'); c.fillStyle = gr; c.fillRect(0, 0, 640, 640); c.translate(R, R);
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, b = i % 5 === 0; c.strokeStyle = b ? '#ffdca0' : 'rgba(255,200,120,.45)'; c.lineWidth = b ? 9 : 3; c.beginPath(); c.moveTo(Math.cos(a) * 306, Math.sin(a) * 306); c.lineTo(Math.cos(a) * (b ? 272 : 292), Math.sin(a) * (b ? 272 : 292)); c.stroke(); }
    c.fillStyle = '#ffe3b0'; c.textAlign = 'center'; c.textBaseline = 'middle'; if ('letterSpacing' in c) c.letterSpacing = '0px'; letra(c, 70); c.fillText('12', 0, -232); c.fillText('3', 238, 5); c.fillText('9', -238, 5);
    if (!retrato) { c.fillStyle = '#0a0503'; c.beginPath(); c.roundRect(-84, 196, 168, 70, 12); c.fill(); c.strokeStyle = '#a97c3a'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#ffb347'; letra(c, 62); c.fillText(txt, 0, 235); } else c.fillText('6', 0, 238);
    fc.t.needsUpdate = true;
    if (hd) { const k = hd.g; k.fillStyle = '#0c0603'; k.fillRect(0, 0, 512, 200); k.textAlign = 'center'; k.textBaseline = 'middle'; letra(k, 170); k.fillStyle = '#ffb347'; k.shadowColor = '#ff7a1a'; k.shadowBlur = 22; k.fillText(txt, 256, 112); k.shadowBlur = 0; hd.t.needsUpdate = true; }
  }
  function pintaTexto(s) { const c = tt.g; c.clearRect(0, 0, 512, 160); c.textAlign = 'center'; c.textBaseline = 'middle'; if ('letterSpacing' in c) c.letterSpacing = '6px'; letra(c, s.length > 7 ? 126 : 140); c.lineWidth = 18; c.lineJoin = 'round'; c.strokeStyle = 'rgba(62,6,2,.85)'; c.strokeText(s, 259, 86); c.fillStyle = '#fff0d8'; c.fillText(s, 259, 86); tt.t.needsUpdate = true; }
  function pintaChat(s, pisca) {
    const c = ct.g, on = s.inCall, gr = c.createRadialGradient(320, 186, 20, 320, 186, 390); gr.addColorStop(0, on ? '#0c3322' : '#07130d'); gr.addColorStop(1, on ? '#04120b' : '#030705'); c.fillStyle = gr; c.fillRect(0, 0, 640, 372); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; const F2 = (px, k = 600) => { c.font = `${k} ${px}px ui-monospace, "Cascadia Mono", Consolas, monospace`; }, corta = (t, W2) => { if (c.measureText(t).width <= W2) return t; while (t && c.measureText(t + '…').width > W2) t = t.slice(0, -1); return t + '…'; };
    c.shadowColor = '#3dffa0'; c.shadowBlur = on ? 12 : 0;
    if (on) {      // as três últimas linhas, com as mensagens quebradas
      const l = []; F2(62); for (const m of (s.msgs || []).slice(-3)) { const nome = corta(String(m.n || ''), 220) + ' '; let linha = '', x0 = c.measureText(nome).width, pri = nome; for (const pal of String(m.t || '').replace(/\s+/g, ' ').slice(0, 90).split(' ')) { const tenta = linha ? linha + ' ' + pal : pal; if (c.measureText(tenta).width > 564 - x0 && linha) { l.push([pri, linha, x0]); pri = ''; x0 = 0; linha = pal; } else linha = tenta; } l.push([pri, corta(linha, 564 - x0), x0]); }
      let y = 88; if (!l.length) { c.fillStyle = '#5fbf92'; c.fillText('diz um oi', 40, y); }
      for (const [nome, t, x0] of l.slice(-3)) { if (nome) { F2(62, 700); c.fillStyle = '#ffcf96'; c.fillText(nome, 40, y); } F2(62); c.fillStyle = '#a6ffd2'; c.fillText(t, 40 + x0, y); y += 84; }
      if (pisca) { c.fillStyle = '#a6ffd2'; c.fillRect(40, 306, 32, 44); }
      if (s.unread) { const n = s.unread > 9 ? '9+' : String(s.unread); c.shadowBlur = 0; c.fillStyle = '#ff7a2a'; c.beginPath(); c.arc(578, 322, 36, 0, 7); c.fill(); c.fillStyle = '#2a0d02'; F2(46, 800); c.textAlign = 'center'; c.fillText(n, 578, 338); } }
    c.shadowBlur = 0; ct.t.needsUpdate = true;
  }
  if (document.fonts && document.fonts.load) document.fonts.load('700 100px "Brainshow Caps"').then(() => { fonteOk = true; chave = chTxt = ''; pintaRotulos(); }).catch(() => {}); pintaRotulos();

  let voz = 0, luzM = 0, solta = 0, doido = 0;
  return {
    g, alvos, pecas, dial, tela, telaW: sw / 2, telaH: sh / 2, H, B, cy, base: F, usaTv: (t) => { if (tmat.map !== t) { tmat.map = t; tmat.needsUpdate = true; } },
    // onde a régua dos meus botões encaixa, em medidas do painel
regua: retrato || !regua ? null : (k) => { const l = {}, y = -0.386; for (const [a, x] of [['mute', -0.795], ['deaf', -0.675], ['cam', -0.555], ['screen', -0.435], ['appaudio', -0.315], ['emo', 0.215], ['look', 0.328], ['full', 0.441], ['gear', 0.554], ['power', 0.732]]) l[a] = [x / k, 0, (sup(x, y) + 0.004) / k, giro0(x)]; return { y, l }; },
    // s: o estado da sala; sobre: o alvo com o mouse em cima; voz 0..1
    anda(now, dt, s) {
      const t = now / 1000, d = new Date(), mi = d.getMinutes(), se = d.getSeconds() + d.getMilliseconds() / 1000, hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(mi).padStart(2, '0'), ease = (v) => Math.min(1, dt * v);
      if (chave !== hhmm + fonteOk) { chave = hhmm + fonteOk; pintaFace(hhmm); }
      doido += ((s.caos ? 1 : 0) - doido) * ease(3); const giro = doido > 0.01 ? t * 7 * doido : 0;      // no modo caos o relógio perde o juízo
      hm.rotation.z = -(mi + se / 60) / 60 * Math.PI * 2 - giro; hh.rotation.z = -((d.getHours() % 12) + mi / 60) / 12 * Math.PI * 2 + giro * 0.6; hs.rotation.z = -Math.floor(se) / 60 * Math.PI * 2 - giro * 2;
      const txt = (s.brk ? 'VOLTAR' : s.on ? 'NO AR' : 'PROGRAMA'); if (chTxt !== txt + fonteOk) { chTxt = txt + fonteOk; pintaTexto(txt); }
      dome.userData.tip = s.on ? 'Encerrar o programa' : 'Começar o programa';
      dv.emissiveIntensity += ((s.on ? 0.55 + 0.3 * Math.sin(t * 3.3) : s.sobre === dome ? 0.32 : s.inCall ? 0.1 : 0.02) - dv.emissiveIntensity) * ease(9); go.position.z += ((now - dome.userData.press < 170 ? -0.011 : 0) - go.position.z) * ease(28);
      face.material.color.setScalar(s.inCall ? 1 : 0.45);
      for (const k of raios) { const p = now - k.userData.press < 170, o = s.sobre === k; k.position.z += ((p ? 0.001 : 0.006) - k.position.z) * ease(30); k.material.emissiveIntensity += ((p ? 1.1 : o ? 0.5 : s.on ? 0.1 : 0) - k.material.emissiveIntensity) * ease(12); }
      // anel de vozes: sobe dos dois lados, de baixo para cima
      const quer = s.inCall ? Math.min(1, s.voz * 1.25) : 0; voz += (quer - voz) * ease(quer > voz ? 18 : 5); for (let i = 0; i < N; i++) { const p = Math.abs(((i + 0.5) / N) * 2 - 1), f = 1 - p, lig = voz * 1.04 > f ? 1 : 0; if (lig) cor.setRGB(f > 0.8 ? 2.2 : 1.9, f > 0.8 ? 0.35 : 1.05, f > 0.8 ? 0.12 : 0.3); else cor.setRGB(s.inCall ? 0.16 : 0.05, s.inCall ? 0.085 : 0.03, 0.02); leds.setColorAt(i, cor); } leds.instanceColor.needsUpdate = true;
      // instrumentos
      for (const k in pecas) { const p = pecas[k], o = s.sobre && s.sobre.userData.prop === k && s.sobre.userData.modulo; p.k += ((o ? 1 : 0) - p.k) * ease(12); p.g.scale.setScalar(p.e * (1 + 0.045 * p.k)); p.g.position.z = p.z0 + 0.008 * p.k; }
      const pis = Math.floor(now / 600) % 2, ck = [s.inCall, pis, s.unread, (s.msgs || []).length, s.msgs && s.msgs.length ? s.msgs[s.msgs.length - 1].t : ''].join('|'); if (ck !== chChat) { chChat = ck; pintaChat(s, !!pis); }
      cmat.color.setScalar(s.inCall ? (s.unread ? 1.25 + 0.2 * Math.sin(t * 4) : 1.05) + 0.25 * pecas.chat.k : 0.6); tmat.color.setScalar(s.inCall ? 0.95 + 0.35 * pecas.tv.k : 0.4); luzT.material.color.setRGB(s.tela ? 2 : 0.2, s.tela ? 0.3 : 0.05, 0.05);
      luzM += ((s.musica ? 1 : s.inCall ? 0.42 : 0.14) - luzM) * ease(3); gmat.color.setScalar(luzM * (1 + 0.25 * pecas.radio.k)); ag.rotation.z += ((s.musica ? 0.35 * Math.sin(t * 2.3) + 0.4 * Math.sin(t * 5.9) * Math.sin(t * 1.3) : 1.12) - ag.rotation.z) * ease(7);
      solta += ((s.novos ? 1 : 0.35 * pecas.caixa.k) - solta) * ease(6); gav.position.set(0, -0.046 - 0.012 * solta, 0.019 + 0.02 * solta); const n = Math.min(5, s.arquivos || 0); pastas.forEach((p, i) => { p.g.visible = i >= 5 - Math.max(1, n); const topo = i === 4 && s.novos; p.g.position.y = p.y + (topo ? 0.014 + 0.008 * Math.abs(Math.sin(t * 3.4)) : 0.006 * solta); p.m.emissiveIntensity = topo ? 0.45 + 0.3 * Math.sin(t * 3.4) : 0; });
    },
  };
}
