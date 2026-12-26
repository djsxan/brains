// Objetos da bancada: terminal, TV, mesa de som, despertador e rádio. Tudo modelado aqui, sem arquivo externo.
// A mesma família dos potes: metal escovado, latão, nogueira, vidro fumê, e luz só onde há função.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

export function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; }

// ---------- madeira ----------
// Veio de verdade: anéis cortados no comprido, entortados por ruído, mais os poros finos.
export function woodTexture(base, dark, size = 512) {
  const W = size, H = size / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const b = new THREE.Color(base), k = dark.split(',').map((v) => Number(v) / 255); b.convertLinearToSRGB();
  const P = new Float32Array(1024); for (let i = 0; i < 1024; i++) P[i] = Math.random();
  const n = (x, y, px, py) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), at = (a, e) => P[(((a % px) + px) % px * 7 + (((e % py) + py) % py) * 131 + px * 17) % 1024]; return (at(xi, yi) * (1 - su) + at(xi + 1, yi) * su) * (1 - sv) + (at(xi, yi + 1) * (1 - su) + at(xi + 1, yi + 1) * su) * sv; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;                                // cada ruído fecha um número inteiro de células: a textura emenda nas pontas
    const bend = n(u * 6, v * 8, 6, 8) * 4.2 + n(u * 24, v * 48, 24, 48) * 0.6, ring = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 9 + bend * 2.4);
    const line = Math.pow(ring, 3) * 0.5, pore = n(u * 40, v * 128, 40, 128) > 0.76 ? 0.18 : 0, tone = (n(u * 5, v * 12, 5, 12) - 0.5) * 0.24, a = Math.min(0.85, line + pore), i = (y * W + x) * 4;
    d[i] = 255 * (b.r * (1 - a) + k[0] * a + b.r * tone); d[i + 1] = 255 * (b.g * (1 - a) + k[1] * a + b.g * tone); d[i + 2] = 255 * (b.b * (1 - a) + k[2] * a + b.b * tone); d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- peças ----------
const rr = (S, w, h, r) => { const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2); S.moveTo(x + r, y); S.lineTo(x + w - r, y); S.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); S.lineTo(x + w, y + h - r); S.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); S.lineTo(x + r, y + h); S.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); S.lineTo(x, y + r); S.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return S; };
const at = (m, g, x, y, z, shadow) => { m.position.set(x, y, z); if (shadow) m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const cyl = (g, r1, r2, h, mat, x, y, z, seg = 32) => at(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat), g, x, y, z);
const rbox = (g, w, h, d, mat, x, y, z, r = 0.012) => at(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat), g, x, y, z, true);
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
// caixa de frente arredondada e quina chanfrada (extrusão), a forma dos gabinetes
function shell(g, w, h, d, r, bevel, mat, x, y, z) {
  const geo = new THREE.ExtrudeGeometry(rr(new THREE.Shape(), w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 10 }); geo.translate(0, 0, -(d - bevel * 2) / 2);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 2.2);
  return at(new THREE.Mesh(geo, mat), g, x, y, z, true);
}
// moldura: retângulo arredondado com um buraco arredondado
function frame(g, w, h, r, iw, ih, ir, d, bevel, mat, x, y, z) {
  const S = rr(new THREE.Shape(), w - bevel * 2, h - bevel * 2, r); S.holes.push(rr(new THREE.Path(), iw + bevel * 2, ih + bevel * 2, ir + bevel));
  const geo = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 });
  return at(new THREE.Mesh(geo, mat), g, x, y, z);
}
// placa plana de cantos redondos, com a textura cobrindo de ponta a ponta
function panel(g, w, h, r, mat, x, y, z) {
  const geo = new THREE.ShapeGeometry(rr(new THREE.Shape(), w, h, r), 10), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return at(new THREE.Mesh(geo, mat), g, x, y, z);
}
function knob(g, r, body, cap, x, y, z, depth = 0.016) {
  const k = new THREE.Group(); k.position.set(x, y, z); g.add(k);
  const a = new THREE.Mesh(lathe([[0, 0], [r * 1.12, 0], [r * 1.12, depth * 0.18], [r, depth * 0.26], [r * 0.95, depth * 0.88], [r * 0.86, depth], [0, depth]], 40), body); a.rotation.x = Math.PI / 2; a.castShadow = true; k.add(a);
  const b = new THREE.Mesh(new THREE.CircleGeometry(r * 0.74, 36), cap); b.position.z = depth + 0.0004; k.add(b);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.13, r * 0.52), new THREE.MeshBasicMaterial({ color: 0xfff1d6 })); m.position.set(0, r * 0.46, depth + 0.0009); k.add(m);
  return k;
}
// reflexo de janela num vidro plano: duas faixas inclinadas, bem leves
let sheenT = null;
function sheen(g, w, h, r, x, y, z, k = 0.07) {
  if (!sheenT) { const s = canvasTex(256, 160); const gr = s.g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.75, 'rgba(255,255,255,0)'); s.g.fillStyle = gr; for (const [a, b] of [[24, 74], [86, 102]]) { s.g.beginPath(); s.g.moveTo(a + 46, 0); s.g.lineTo(b + 46, 0); s.g.lineTo(b - 26, 160); s.g.lineTo(a - 26, 160); s.g.fill(); } s.t.needsUpdate = true; sheenT = s.t; }
  return panel(g, w, h, r, new THREE.MeshBasicMaterial({ map: sheenT, transparent: true, opacity: k, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), x, y, z);
}

export function materials(env, brushed) {
  const M = (o) => new THREE.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 0.45 }, o)), L = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ envMap: env, envMapIntensity: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.22 }, o));
  return {
    // equipamento dos anos 90: plástico preto e grafite, com alumínio escovado no lugar do latão (os nomes dos materiais ficaram do tema antigo)
    nogueira: L({ color: 0x17191d, roughness: 0.48, clearcoat: 0.4, clearcoatRoughness: 0.35 }), ebano: L({ color: 0x0b0c0e, roughness: 0.5 }),
    grafite: M({ color: 0x3b4543, metalness: 1, roughness: 0.52, roughnessMap: brushed, envMapIntensity: 0.7 }), latao: M({ color: 0x8e99a1, metalness: 1, roughness: 0.3, envMapIntensity: 0.8 }), aco: M({ color: 0xc6d0cc, metalness: 1, roughness: 0.2, envMapIntensity: 0.65 }),
    marfim: L({ color: 0x24282d, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 }), marfim2: L({ color: 0x15181b, roughness: 0.6, clearcoat: 0.2 }), preto: L({ color: 0x0e1110, roughness: 0.45, clearcoat: 0.6 }), borracha: M({ color: 0x232a2b, roughness: 0.75, envMapIntensity: 0.2 }),
    esmalte: L({ color: 0x1b2026, roughness: 0.35, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.7 }), rosa: L({ color: 0xd8568f, roughness: 0.5 }), agua: L({ color: 0x4fc7b3, roughness: 0.5 }), vermelho: L({ color: 0xc7261c, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), ambar: L({ color: 0xe0a13c, roughness: 0.4, clearcoat: 0.8 }),
  };
}

// ---------- terminal (chat) ----------
export function terminal(g, m) {
  const out = {};
  g.add(new THREE.Mesh(lathe([[0, 0], [0.105, 0], [0.108, 0.004], [0.104, 0.009], [0.05, 0.016], [0.04, 0.03], [0.044, 0.05], [0, 0.05]], 56), m.grafite));      // pé de metal torneado
  const head = new THREE.Group(); head.position.set(0, 0.168, 0); head.rotation.x = -0.07; g.add(head);
  shell(head, 0.46, 0.248, 0.13, 0.044, 0.012, m.marfim, 0, 0, 0.035); shell(head, 0.4, 0.2, 0.14, 0.05, 0.03, m.marfim2, 0, 0, -0.055);          // carcaça em dois volumes: frente e o cano do tubo
  frame(head, 0.43, 0.216, 0.03, 0.392, 0.178, 0.018, 0.004, 0.004, m.preto, 0, 0.004, 0.0995);
  out.term = canvasTex(1024, 468);
  out.tela = panel(head, 0.398, 0.184, 0.018, new THREE.MeshBasicMaterial({ map: out.term.t, color: new THREE.Color(1.3, 1.3, 1.3), toneMapped: false }), 0, 0.004, 0.1012); sheen(head, 0.398, 0.184, 0.018, 0, 0.004, 0.1018, 0.06);
  rbox(head, 0.032, 0.006, 0.004, m.latao, -0.188, -0.1135, 0.1012, 0.002);
  out.led = at(new THREE.Mesh(new THREE.CircleGeometry(0.0036, 20), new THREE.MeshBasicMaterial({ color: 0x143322, toneMapped: false })), head, 0.19, -0.1135, 0.1014);
  for (let i = 0; i < 13; i++) rbox(head, 0.013, 0.003, 0.062, m.preto, -0.144 + i * 0.024, 0.1235, 0.03, 0.0014);
  const kb = new THREE.Group(); kb.position.set(0, 0.014, 0.205); kb.rotation.x = 0.12; g.add(kb);
  shell(kb, 0.316, 0.104, 0.02, 0.016, 0.005, m.marfim, 0, 0, 0).rotation.x = -Math.PI / 2;
  const key = new RoundedBoxGeometry(0.0192, 0.0095, 0.0172, 3, 0.0032), mats = [m.marfim, m.marfim2, m.agua, m.rosa], sets = [[], [], [], []];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) sets[r === 0 && c === 0 ? 3 : c === 12 && r === 2 ? 2 : c === 0 || c === 12 || r === 0 ? 1 : 0].push([-0.132 + c * 0.022, 0.013 + (r === 0 ? 0.001 : 0), -0.033 + r * 0.0195, 1]);
  sets[0].push([0, 0.013, 0.045, 6.2]); sets[1].push([-0.1, 0.013, 0.045, 2.4], [0.1, 0.013, 0.045, 2.4]);
  const m4 = new THREE.Matrix4();
  sets.forEach((list, i) => { const im = new THREE.InstancedMesh(key, mats[i], list.length); list.forEach(([x, y, z, sx], n) => im.setMatrixAt(n, m4.makeScale(sx, 1, 1).setPosition(x, y, z))); im.castShadow = true; im.frustumCulled = false; kb.add(im); });
  return out;
}

// ---------- TV ----------
// Tela 16:9 de verdade e plana: a transmissão encaixa sem cortar nem sobrar borda.
export const TV = { w: 0.46, h: 0.305, sw: 0.424, sh: 0.2385 };
export function tv(g, m) {
  const out = {}, cy = 0.17;
  shell(g, 0.46, 0.27, 0.15, 0.026, 0.007, m.nogueira, 0, cy, 0.03); shell(g, 0.36, 0.2, 0.1, 0.03, 0.02, m.preto, 0, cy, -0.08);
  // na bancada, pés e antena; em close, pendurada por duas hastes de latão
  const stand = out.stand = new THREE.Group(), hang = out.hang = new THREE.Group(); hang.visible = false; g.add(stand, hang);
  for (const s of [-1, 1]) { cyl(hang, 0.0028, 0.0028, 1, m.latao, s * 0.14, 0.8, 0.03, 14).userData.haste = true; cyl(hang, 0.009, 0.011, 0.008, m.latao, s * 0.14, 0.308, 0.03, 28); }
  for (const [x, z] of [[-0.17, 0.075], [0.17, 0.075], [-0.17, -0.02], [0.17, -0.02]]) { const s = Math.sign(x), leg = cyl(stand, 0.0085, 0.005, 0.04, m.ebano, x + s * 0.004, 0.02, z, 16); leg.rotation.z = s * 0.2; leg.castShadow = true; const tip = cyl(stand, 0.0056, 0.0046, 0.008, m.latao, x + s * 0.0075, 0.004, z, 16); tip.rotation.z = s * 0.2; }
  const sy = cy + 0.0085;
  frame(g, 0.442, 0.2565, 0.013, TV.sw + 0.004, TV.sh + 0.004, 0.006, 0.0022, 0.0016, m.latao, 0, sy, 0.1048);
  panel(g, TV.sw + 0.006, TV.sh + 0.006, 0.007, new THREE.MeshBasicMaterial({ color: 0x020303 }), 0, sy, 0.1056);
  out.idle = canvasTex(768, 432); out.screen = panel(g, TV.sw, TV.sh, 0.005, new THREE.MeshBasicMaterial({ map: out.idle.t, toneMapped: false }), 0, sy, 0.1062); out.glass = sheen(g, TV.sw, TV.sh, 0.005, 0, sy, 0.1066, 0.06);
  // rodapé: alto-falante, marca, botões e luz
  const by = cy - 0.1238, dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0013, 10), m.preto, 66), m4 = new THREE.Matrix4(); for (let i = 0; i < 66; i++) dots.setMatrixAt(i, m4.makeTranslation(-0.058 + (i % 22) * 0.0055, by - 0.0055 + Math.floor(i / 22) * 0.0055, 0.1053)); dots.frustumCulled = false; g.add(dots);
  const mark = canvasTex(256, 48); mark.g.font = '600 38px "Segoe UI", system-ui, sans-serif'; mark.g.fillStyle = '#aab6bf'; mark.g.textBaseline = 'middle'; mark.g.fillText('brains', 2, 25); mark.t.needsUpdate = true;
  at(new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.012), new THREE.MeshBasicMaterial({ map: mark.t, transparent: true })), g, -0.176, by, 0.1056);
  out.knobs = [0.168, 0.192].map((x) => knob(g, 0.0074, m.grafite, m.latao, x, by, 0.104, 0.009));
  out.led = at(new THREE.Mesh(new THREE.CircleGeometry(0.0028, 18), new THREE.MeshBasicMaterial({ color: 0x551111, toneMapped: false })), g, 0.146, by, 0.1057);
  at(new THREE.Mesh(new THREE.SphereGeometry(0.022, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.grafite), stand, 0, 0.304, 0, true);
  for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.008, 0.318, 0); a.rotation.z = -s * 0.52; stand.add(a); cyl(a, 0.0022, 0.0024, 0.1, m.latao, 0, 0.05, 0, 10); cyl(a, 0.0013, 0.0014, 0.12, m.aco, 0, 0.155, 0, 10); at(new THREE.Mesh(new THREE.SphereGeometry(0.0045, 14, 10), m.latao), a, 0, 0.216, 0); }
  return out;
}

// ---------- mesa de som ----------
export function mesa(g, m, fxs, trace) {
  const out = {}, colors = ['#ff7d8c', '#ffc06a', '#ffe88a', '#8ff5e2', '#8fd0ff', '#c5a6ff', '#ffa3d0', '#b4ec95', '#f3e7c4', '#ff9d73'];
  const deck = new THREE.Group(); deck.position.set(0, 0.052, 0.012); deck.rotation.x = 0.46; g.add(deck);
  rbox(g, 0.44, 0.036, 0.19, m.preto, 0, 0.018, -0.005, 0.008); rbox(deck, 0.436, 0.028, 0.212, m.grafite, 0, 0, 0, 0.006);
  for (const s of [-1, 1]) { const S = new THREE.Shape([[-0.108, 0], [0.108, 0], [0.108, 0.03], [0.1, 0.038], [-0.05, 0.112], [-0.062, 0.156], [-0.07, 0.162], [-0.1, 0.162], [-0.108, 0.154]].map(([a, b]) => new THREE.Vector2(a, b))), geo = new THREE.ExtrudeGeometry(S, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 4 }); geo.translate(0, 0, -0.005); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.5, uv.getY(i) * 2.5); const c = at(new THREE.Mesh(geo, m.nogueira), g, s * 0.226, 0.003, 0, true); c.rotation.y = -Math.PI / 2; }      // laterais de madeira
  out.pads = fxs.map((fx, i) => {
    const x = -0.178 + (i % 5) * 0.054, z = -0.022 + Math.floor(i / 5) * 0.056, col = new THREE.Color(colors[i]);
    rbox(deck, 0.0475, 0.004, 0.0475, new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.75), toneMapped: false }), x, 0.0138, z, 0.002).castShadow = false;       // luz que vaza em volta da tecla
    const pad = rbox(deck, 0.0445, 0.015, 0.0445, m.borracha.clone(), x, 0.0195, z, 0.006); pad.material.emissive.copy(col); pad.material.emissiveIntensity = 0.035;
    const k = canvasTex(128, 128); k.g.scale(128 / 24, 128 / 24); k.g.strokeStyle = colors[i]; k.g.lineWidth = 2; k.g.lineCap = k.g.lineJoin = 'round'; k.g.stroke(new Path2D(trace[fx.id])); k.t.needsUpdate = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), new THREE.MeshBasicMaterial({ map: k.t, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5), toneMapped: false })); f.rotation.x = -Math.PI / 2; f.position.y = 0.0078; pad.add(f);
    pad.userData = { act: 'sfx:' + fx.id, tip: fx.nome + ' (tecla ' + ((i + 1) % 10) + ')', rest: 0.0195, press: 0 }; return pad;
  });
  // três controles deslizantes, só de enfeite
  for (let i = 0; i < 3; i++) { const x = 0.086 + i * 0.022; rbox(deck, 0.0036, 0.003, 0.1, m.preto, x, 0.0135, 0.006, 0.0012); const f = rbox(deck, 0.0145, 0.012, 0.021, m.aco, x, 0.019, [0.022, -0.018, 0.006][i], 0.003); rbox(f, 0.0146, 0.0006, 0.0018, m.preto, 0, 0.0061, 0, 0.0002).castShadow = false; }
  cyl(deck, 0.0325, 0.0345, 0.009, m.latao, 0.178, 0.0165, -0.014, 56);
  const go = at(new THREE.Mesh(lathe([[0, -0.014], [0.0268, -0.014], [0.0268, 0.004], [0.0245, 0.0085], [0.017, 0.0118], [0, 0.0132]], 56), m.vermelho.clone()), deck, 0.178, 0.029, -0.014, true); go.userData = { act: 'show', tip: 'Começar o programa', rest: 0.029, press: 0 }; out.go = go;
  const brk = rbox(deck, 0.052, 0.013, 0.026, m.ambar, 0.178, 0.0195, 0.052, 0.005); brk.userData = { act: 'break', tip: 'Intervalo comercial', rest: 0.0195, press: 0 }; out.brk = brk;
  for (const s of [-1, 1]) rbox(brk, 0.0036, 0.0008, 0.012, m.preto, s * 0.0044, 0.0066, 0, 0.0003).castShadow = false;
  // ponte com dois medidores de volume que mexem com as vozes, e o NO AR no meio
  const br = new THREE.Group(); br.position.set(0, 0.138, -0.079); br.rotation.x = -0.12; g.add(br); rbox(br, 0.438, 0.066, 0.036, m.grafite, 0, 0, 0, 0.006);
  const vt = canvasTex(320, 176), v = vt.g; const gr = v.createRadialGradient(160, 200, 10, 160, 150, 190); gr.addColorStop(0, '#fff0c4'); gr.addColorStop(1, '#d79a4a'); v.fillStyle = gr; v.fillRect(0, 0, 320, 176); v.translate(160, 186); v.lineCap = 'round';
  for (let i = 0; i <= 10; i++) { const a = -0.82 + i * 0.164; v.save(); v.rotate(a); v.strokeStyle = i > 7 ? '#c2281c' : '#3a2413'; v.lineWidth = i % 2 ? 3 : 5; v.beginPath(); v.moveTo(0, -132); v.lineTo(0, i % 2 ? -144 : -151); v.stroke(); v.restore(); }
  v.lineWidth = 4; v.strokeStyle = '#3a2413'; v.beginPath(); v.arc(0, 0, 130, -Math.PI / 2 - 0.82, -Math.PI / 2 + 0.33); v.stroke(); v.strokeStyle = '#c2281c'; v.lineWidth = 8; v.beginPath(); v.arc(0, 0, 130, -Math.PI / 2 + 0.36, -Math.PI / 2 + 0.82); v.stroke(); v.fillStyle = '#3a2413'; v.font = '700 26px Georgia, serif'; v.textAlign = 'center'; v.fillText('VU', 0, -72); vt.t.needsUpdate = true;
  out.vu = [-0.166, 0.166].map((x) => {
    frame(br, 0.088, 0.053, 0.007, 0.08, 0.045, 0.004, 0.0016, 0.0012, m.latao, x, 0, 0.018); const face = panel(br, 0.081, 0.046, 0.004, new THREE.MeshBasicMaterial({ map: vt.t, color: new THREE.Color(0.35, 0.35, 0.35), toneMapped: false }), x, 0, 0.0186);
    const n = new THREE.Group(); n.position.set(x, -0.0255, 0.0192); const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.0011, 0.037), new THREE.MeshBasicMaterial({ color: 0x1a0d06 })); nm.position.y = 0.0205; n.add(nm); n.rotation.z = 0.82; br.add(n); sheen(br, 0.081, 0.046, 0.004, x, 0, 0.0196, 0.1); return { n, face, a: 0 };
  });
  out.sign = canvasTex(640, 160); frame(br, 0.194, 0.053, 0.007, 0.186, 0.045, 0.004, 0.0016, 0.0012, m.latao, 0, 0, 0.018);
  panel(br, 0.187, 0.046, 0.004, new THREE.MeshBasicMaterial({ map: out.sign.t, toneMapped: false }), 0, 0, 0.0186); sheen(br, 0.187, 0.046, 0.004, 0, 0, 0.0196, 0.07);
  return out;
}

// ---------- despertador ----------
export function clock(g, m) {
  const out = {}, cy = 0.112;
  const b = at(new THREE.Mesh(lathe([[0, -0.036], [0.058, -0.036], [0.074, -0.03], [0.083, -0.018], [0.086, 0], [0.086, 0.02], [0.083, 0.026], [0, 0.026]], 80), m.esmalte), g, 0, cy, 0, true); b.rotation.x = Math.PI / 2;
  const rim = at(new THREE.Mesh(lathe([[0.0745, 0.02], [0.0745, 0.03], [0.0765, 0.0335], [0.082, 0.0345], [0.0868, 0.0315], [0.088, 0.026], [0.0868, 0.0205]], 88), m.latao), g, 0, cy, 0, true); rim.rotation.x = Math.PI / 2;
  const f = canvasTex(768, 768), c = f.g; c.translate(384, 384); const bg = c.createRadialGradient(0, -60, 40, 0, 0, 384); bg.addColorStop(0, '#fbf4e2'); bg.addColorStop(1, '#e6d8b8'); c.fillStyle = bg; c.beginPath(); c.arc(0, 0, 384, 0, 7); c.fill();
  c.strokeStyle = c.fillStyle = '#1c3a35'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 88px "Segoe UI", system-ui, sans-serif';
  for (let n = 1; n <= 12; n++) { const a = n * Math.PI / 6; c.fillText(String(n), Math.sin(a) * 262, 6 - Math.cos(a) * 262); }
  for (let n = 0; n < 60; n++) { c.save(); c.rotate(n * Math.PI / 30); c.fillRect(n % 5 ? -1.5 : -4, -366, n % 5 ? 3 : 8, n % 5 ? 16 : 28); c.restore(); }
  c.font = '600 40px "Segoe UI", system-ui, sans-serif'; c.fillStyle = '#c0467f'; c.fillText('brains', 0, -122); f.t.needsUpdate = true;
  at(new THREE.Mesh(new THREE.CircleGeometry(0.0755, 80), new THREE.MeshStandardMaterial({ map: f.t, emissiveMap: f.t, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.7 })), g, 0, cy, 0.0268);
  const hand = (w0, w1, len, back) => { const s = new THREE.Shape(); s.moveTo(-w0 / 2, -back); s.lineTo(w0 / 2, -back); s.lineTo(w1 / 2, len); s.lineTo(-w1 / 2, len); return new THREE.ShapeGeometry(s); };
  out.hands = [[hand(0.0062, 0.0042, 0.038, 0.01), 0x17322d], [hand(0.0048, 0.003, 0.058, 0.012), 0x17322d], [hand(0.0016, 0.0009, 0.064, 0.016), 0xd8468a]].map(([geo, color], n) => { const pv = new THREE.Group(); pv.position.set(0, cy, 0.0278 + n * 0.0011); pv.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }))); g.add(pv); return pv; });
  at(new THREE.Mesh(new THREE.CircleGeometry(0.0042, 24), m.latao), g, 0, cy, 0.0316);
  const s = sheen(g, 0.118, 0.1, 0.05, 0, cy + 0.006, 0.033, 0.13); s.renderOrder = 2;
  for (const k of [-1, 1]) {
    const bell = new THREE.Group(); bell.position.set(k * 0.047, cy + 0.081, -0.002); bell.rotation.z = -k * 0.52; g.add(bell); cyl(bell, 0.003, 0.003, 0.02, m.aco, 0, -0.002, 0, 12);
    at(new THREE.Mesh(lathe([[0.0345, 0], [0.036, 0.002], [0.0345, 0.0035], [0.0325, 0.0135], [0.0255, 0.0225], [0.013, 0.028], [0, 0.029]], 48), m.latao), bell, 0, 0.004, 0, true); at(new THREE.Mesh(new THREE.SphereGeometry(0.0046, 16, 12), m.aco), bell, 0, 0.036, 0);
    const foot = cyl(g, 0.0052, 0.0038, 0.05, m.latao, k * 0.056, 0.027, 0.004, 18); foot.rotation.z = k * 0.5; foot.castShadow = true; at(new THREE.Mesh(new THREE.SphereGeometry(0.0078, 20, 14), m.latao), g, k * 0.0685, 0.0078, 0.004, true);
  }
  out.hammer = new THREE.Group(); out.hammer.position.set(0, cy + 0.084, -0.002); g.add(out.hammer); cyl(out.hammer, 0.0018, 0.0018, 0.028, m.aco, 0, 0.012, 0, 10); at(new THREE.Mesh(new RoundedBoxGeometry(0.015, 0.0085, 0.0085, 3, 0.0032), m.aco), out.hammer, 0, 0.028, 0);
  const h = at(new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0026, 12, 48, Math.PI), m.latao), g, 0, cy + 0.108, -0.002, true); h.scale.set(1, 0.8, 1);
  return out;
}

// ---------- rádio ----------
export function radio(g, m) {
  const out = {}, cy = 0.118;
  shell(g, 0.37, 0.196, 0.125, 0.03, 0.007, m.nogueira, 0, cy, 0);
  for (const x of [-0.13, 0.13]) for (const z of [-0.036, 0.036]) cyl(g, 0.011, 0.009, 0.02, m.latao, x, 0.01, z, 24);
  frame(g, 0.35, 0.176, 0.022, 0.342, 0.168, 0.019, 0.0016, 0.0012, m.latao, 0, cy, 0.0622); panel(g, 0.344, 0.17, 0.019, m.marfim, 0, cy, 0.0632);
  // alto-falante de furinhos em círculos; tocando, uma onda de luz âmbar corre do centro para fora
  const holes = [[0, 0, 0]]; for (let r = 1; r <= 9; r++) { const n = r * 6; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + r * 0.13; holes.push([Math.cos(a) * r * 0.0078, Math.sin(a) * r * 0.0078, r]); } }
  const hm = new THREE.InstancedMesh(new THREE.CircleGeometry(0.00235, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), holes.length), m4 = new THREE.Matrix4(), col = new THREE.Color(0x14110c); holes.forEach(([x, y], i) => { hm.setMatrixAt(i, m4.makeTranslation(x, y, 0)); hm.setColorAt(i, col); }); hm.frustumCulled = false; at(hm, g, -0.083, cy, 0.0637);
  let quiet = false;
  out.wave = (t, k) => { if (k < 0.01) { if (quiet) return; quiet = true; } else quiet = false; for (let i = 0; i < holes.length; i++) { const w = Math.max(0, Math.sin(holes[i][2] * 0.9 - t * 9)) ** 3 * k * (1 - holes[i][2] * 0.06); hm.setColorAt(i, col.setRGB(0.012 + w * 1.7, 0.009 + w * 0.85, 0.006 + w * 0.22)); } hm.instanceColor.needsUpdate = true; };
  // mostrador
  const d = canvasTex(640, 224), c = d.g, gr = c.createLinearGradient(0, 0, 0, 224); gr.addColorStop(0, '#ffeec6'); gr.addColorStop(1, '#f2c67c'); c.fillStyle = gr; c.fillRect(0, 0, 640, 224); c.fillStyle = '#38220f'; c.textAlign = 'center'; c.font = '600 34px "Segoe UI", system-ui, sans-serif';
  for (let k = 0; k <= 40; k++) { const x = 40 + k * 14, big = k % 8 === 0; c.fillRect(x - (big ? 2.5 : 1), big ? 88 : 98, big ? 5 : 2, big ? 34 : 18); if (big) c.fillText(String(88 + k / 2), x, 70); } c.font = '600 24px "Segoe UI", system-ui, sans-serif'; c.fillStyle = '#9a5a2a'; c.fillText('FM', 48, 190); c.fillText('MHz', 582, 190); d.t.needsUpdate = true;
  frame(g, 0.146, 0.056, 0.009, 0.138, 0.048, 0.006, 0.0016, 0.0012, m.latao, 0.085, cy + 0.042, 0.0636); out.dial = panel(g, 0.139, 0.049, 0.006, new THREE.MeshStandardMaterial({ map: d.t, emissive: 0xffc574, emissiveMap: d.t, emissiveIntensity: 0, roughness: 0.6 }), 0.085, cy + 0.042, 0.0642);
  out.needle = at(new THREE.Mesh(new THREE.PlaneGeometry(0.002, 0.042), new THREE.MeshBasicMaterial({ color: 0xd8342a })), g, 0.085, cy + 0.042, 0.0648); sheen(g, 0.139, 0.049, 0.006, 0.085, cy + 0.042, 0.0654, 0.12);
  out.knobs = [0.046, 0.124].map((x) => knob(g, 0.0195, m.grafite, m.latao, x, cy - 0.036, 0.0632, 0.018));
  for (let i = 0; i < 11; i++) for (const x of [0.046, 0.124]) { const a = -2.3 + i * 0.46; at(new THREE.Mesh(new THREE.CircleGeometry(0.0011, 8), m.preto), g, x + Math.sin(a) * 0.027, cy - 0.036 + Math.cos(a) * 0.027, 0.0636); }
  // alça em arco baixo, de latão com pega de madeira
  const path = new THREE.CatmullRomCurve3([[-0.135, 0], [-0.132, 0.026], [-0.115, 0.041], [-0.08, 0.045], [0.08, 0.045], [0.115, 0.041], [0.132, 0.026], [0.135, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.5);
  at(new THREE.Mesh(new THREE.TubeGeometry(path, 64, 0.0034, 12), m.latao), g, 0, cy + 0.094, 0.004, true); const grip = cyl(g, 0.0076, 0.0076, 0.15, m.ebano, 0, cy + 0.139, 0.004, 28); grip.rotation.z = Math.PI / 2; grip.castShadow = true;
  const ant = new THREE.Group(); ant.position.set(0.158, cy + 0.093, -0.036); ant.rotation.z = -0.5; g.add(ant); out.ant = ant; at(new THREE.Mesh(new THREE.SphereGeometry(0.0062, 16, 12), m.latao), ant, 0, 0, 0); cyl(ant, 0.0026, 0.0028, 0.13, m.aco, 0, 0.066, 0, 12); cyl(ant, 0.0015, 0.0016, 0.13, m.aco, 0, 0.19, 0, 12); at(new THREE.Mesh(new THREE.SphereGeometry(0.0046, 14, 10), m.latao), ant, 0, 0.257, 0);
  return out;
}

// Caixa de papelão dos arquivos: enche de pastas conforme a turma manda coisas; o dossiê rosa salta quando chega algo novo.
export function caixa(g, m) {
  const out = {}, W = 0.22, A = 0.135, D = 0.17, e = 0.005;
  const t = canvasTex(1024, 640), c = t.g; c.fillStyle = '#2b3037'; c.fillRect(0, 0, 1024, 640);
  for (let x = 0; x < 1024; x += 7) { c.fillStyle = `rgba(8, 10, 14, ${0.05 + Math.random() * 0.07})`; c.fillRect(x, 0, 2, 640); }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '200,220,240' : '6,8,12'}, ${Math.random() * 0.1})`; c.fillRect(Math.random() * 1024, Math.random() * 640, 2 + Math.random() * 5, 1 + Math.random() * 2); }
  c.fillStyle = 'rgba(64, 214, 200, .9)'; c.fillRect(452, 0, 120, 150); c.fillStyle = 'rgba(255, 255, 255, .18)'; c.fillRect(452, 0, 120, 10);                           // fita
  c.save(); c.translate(512, 380); c.rotate(-0.04); c.strokeStyle = c.fillStyle = 'rgba(200, 222, 236, .85)'; c.lineWidth = 12; c.beginPath(); c.roundRect(-400, -112, 800, 224, 20); c.stroke();
  c.font = '800 150px "Segoe UI", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; if ('letterSpacing' in c) c.letterSpacing = '10px'; c.fillText('ARQUIVOS', 6, 8); c.restore();
  c.fillStyle = 'rgba(200, 222, 236, .6)'; c.font = '700 56px "Segoe UI", system-ui, sans-serif'; c.textAlign = 'left'; c.fillText('▲▲', 60, 160); c.textAlign = 'right'; c.fillText('FRÁGIL', 964, 160); t.t.needsUpdate = true;
  const liso = new THREE.MeshStandardMaterial({ color: 0x282d34, roughness: 0.8 }), frente = new THREE.MeshStandardMaterial({ map: t.t, roughness: 0.92 }), fundo = new THREE.MeshStandardMaterial({ color: 0x101317, roughness: 1 });
  const cx = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  at(cx(W, A, e, [liso, liso, liso, liso, frente, fundo]), g, 0, A / 2, D / 2, true); at(cx(W, A, e, [liso, liso, liso, liso, fundo, liso]), g, 0, A / 2, -D / 2, true);
  at(cx(e, A, D, [liso, fundo, liso, liso, liso, liso]), g, W / 2, A / 2, 0, true); at(cx(e, A, D, [fundo, liso, liso, liso, liso, liso]), g, -W / 2, A / 2, 0, true); at(cx(W, e, D, fundo), g, 0, e / 2, 0, true);
  const aba = (w, d, x, z, rx, rz) => { const pv = new THREE.Group(); pv.position.set(x, A, z); pv.rotation.set(rx, 0, rz); at(cx(w, 0.07, d, liso), pv, 0, 0.035, 0, true); g.add(pv); };
  aba(W - 0.006, 0.004, 0, D / 2, 2.05, 0); aba(W - 0.006, 0.004, 0, -D / 2, -0.55, 0); aba(0.004, D - 0.006, W / 2, 0, 0, -1.95); aba(0.004, D - 0.006, -W / 2, 0, 0, 1.95);
  const cores = [0xe2c27a, 0xd9b565, 0xcfd9a8, 0xe8cf94, 0xd6a45c];
  const pasta = (cor, z, extra) => { const pv = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8, emissive: cor, emissiveIntensity: 0 }); pv.position.set(0, 0.012, z);
    at(cx(W - 0.035, 0.145, 0.004, mat), pv, 0, 0.0725, 0, true); at(cx(0.055, 0.016, 0.004, mat), pv, extra, 0.152, 0, true); at(cx(W - 0.05, 0.14, 0.0015, new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.9 })), pv, 0.004, 0.076, 0.004); g.add(pv); return { pv, mat }; };
  const pastas = cores.map((cor, i) => { const q = pasta(cor, -D / 2 + 0.028 + i * 0.024, -0.05 + i * 0.025); q.pv.rotation.x = -0.1 + (i % 2) * 0.05; q.pv.rotation.z = (i % 3 - 1) * 0.03; q.pv.visible = false; return q; });
  const d = pasta(0xff5c9c, D / 2 - 0.03, 0.045); d.pv.visible = false; d.pv.rotation.x = -0.06; out.dossie = d.pv; out.dossieMat = d.mat; out.dossieY = 0.012;
  out.nivel = (n, novos) => { const velhas = Math.max(0, n - (novos ? 1 : 0)); pastas.forEach((q, i) => { q.pv.visible = i < Math.min(5, velhas); }); d.pv.visible = novos > 0; };
  return out;
}
