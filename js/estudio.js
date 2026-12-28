// A sala: uma rádio pirata do futuro, com cara de cabine de nave usada. Parede de painéis azul-petróleo com faixa laranja e tubulação,
// uma janela larga atrás dos potes que dá para a cidade (cidade.js, sempre de dia) e o letreiro NO AR. Do lado esquerdo um
// microfone de locutor num braço articulado; do direito uma mesa de som de nogueira e laca, com um canal por pessoa e dois
// ponteiros acesos. A vida vem de pouca coisa: as luzes e os cursores seguem a voz de cada um, as agulhas
// giram com a música, o NO AR acende com o programa e o trânsito cruza a cidade.
import * as THREE from '../vendor/three.module.js';
import { madeira } from './materia.js?v=0.56.0';
import { criaCidade } from './cidade.js?v=0.56.0';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const std = (o) => new THREE.MeshStandardMaterial(o);
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
const FONTE = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const sorte = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// Painel de cabine usada: chapa pintada de azul-petróleo, placas de canto redondo, uma faixa laranja e tinta descascada nas quinas.
function chapa() {
  const S = 1024, t = canvasTex(S, S), g = t.image.getContext('2d'), r = sorte(7), placa = (x, y, w, h, cor) => { g.fillStyle = 'rgba(6,14,18,.8)'; g.beginPath(); g.roundRect(x - 4, y - 3, w + 8, h + 8, 46); g.fill(); g.fillStyle = cor; g.beginPath(); g.roundRect(x, y, w, h, 42); g.fill(); g.strokeStyle = 'rgba(190,225,232,.34)'; g.lineWidth = 3; g.beginPath(); g.roundRect(x + 3, y + 3, w - 6, h - 6, 39); g.stroke(); };
  g.fillStyle = '#27404a'; g.fillRect(0, 0, S, S);
  placa(14, 14, 600, 484, '#4b717b'); placa(638, 14, 372, 484, '#456a74'); placa(14, 638, 372, 372, '#476c76'); placa(410, 638, 600, 372, '#4e747e');
  g.fillStyle = '#b85a24'; g.fillRect(0, 540, S, 54); g.fillStyle = 'rgba(60,24,8,.55)'; g.fillRect(0, 537, S, 3); g.fillRect(0, 594, S, 3);
  for (const [x, y] of [[60, 58], [568, 58], [60, 452], [568, 452], [682, 58], [966, 58], [682, 452], [966, 452], [60, 684], [342, 684], [60, 964], [342, 964], [456, 684], [964, 684], [456, 964], [964, 964]]) { g.fillStyle = 'rgba(8,18,22,.85)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(200,228,234,.45)'; g.beginPath(); g.arc(x - 1, y - 1, 2, 0, 7); g.fill(); }
  // grelha de ventilação numa das placas
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(8,18,22,.8)'; g.beginPath(); g.roundRect(744, 180 + i * 26, 160, 11, 5); g.fill(); }
  // sujeira que escorre e tinta gasta
  for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S, h = 40 + r() * 220, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgba(10,18,20,${0.05 + r() * 0.12})`); gr.addColorStop(1, 'rgba(10,18,20,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 12, h); }
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(205,232,238,.06)' : 'rgba(8,16,20,.1)'; g.fillRect(r() * S, r() * S, 4 + r() * 40, 1 + r() * 2); }
  for (let i = 0; i < 46; i++) { const x = r() * S, y = 541 + (r() < 0.5 ? r() * 7 : 44 + r() * 7); g.fillStyle = 'rgba(66,98,106,.8)'; g.beginPath(); g.ellipse(x, y, 2 + r() * 9, 1 + r() * 3, r() * 3, 0, 7); g.fill(); }
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function espuma() {
  const t = canvasTex(128, 128), g = t.image.getContext('2d'); g.fillStyle = '#15171b'; g.fillRect(0, 0, 128, 128);
  const tri = (cor, a, b, c) => { g.fillStyle = cor; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.fill(); };
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 32 + 16, cy = y * 32 + 16; tri('#3a3e46', [cx - 16, cy - 16], [cx + 16, cy - 16], [cx, cy]); tri('#262a31', [cx - 16, cy - 16], [cx - 16, cy + 16], [cx, cy]); tri('#1b1e24', [cx + 16, cy - 16], [cx + 16, cy + 16], [cx, cy]); tri('#101216', [cx - 16, cy + 16], [cx + 16, cy + 16], [cx, cy]); }
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function parede() {
  const g = new THREE.Group(), Z = -0.95, tt = chapa(); tt.repeat.set(14 / 2.7, 11 / 2.7);
  const muro = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), std({ map: tt, bumpMap: tt, bumpScale: 1.6, roughness: 0.5, metalness: 0.05, color: 0xa6a6a6 })); muro.position.set(0, -1, Z); muro.receiveShadow = true; g.add(muro);
  const lt = canvasTex(1024, 804), lc = lt.image.getContext('2d'); lt.channel = 0; lc.fillStyle = '#000'; lc.fillRect(0, 0, 1024, 804); muro.material.lightMap = lt; muro.material.userData.ambiente = 1.5;
  // tubulação na parte de baixo
  const flange = std({ color: 0x8f6e38, metalness: 1, roughness: 0.5 });
  const cano = (y, raio, cor, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, 14, 14), std({ color: cor, metalness: 0.15, roughness: 0.5 })); m.rotation.z = Math.PI / 2; m.position.set(0, y, Z + z); m.castShadow = m.receiveShadow = true; g.add(m); for (let i = -6; i <= 6; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(raio * 1.35, raio * 1.35, 0.035, 14), flange); f.rotation.z = Math.PI / 2; f.position.set(i * 1.07 + raio * 6, y, Z + z); g.add(f); } };
  cano(-0.66, 0.03, 0xa84a18, 0.06); cano(-0.9, 0.018, 0x6d5a36, 0.04);
  const st = canvasTex(256, 256), sc = st.image.getContext('2d'), gr = sc.createRadialGradient(128, 140, 30, 128, 140, 190); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(3,9,12,.14)'); gr.addColorStop(1, 'rgba(3,9,12,.55)'); sc.fillStyle = gr; sc.fillRect(0, 0, 256, 256);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 6.5), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false })); sombra.position.set(0, 0.6, Z + 0.1); sombra.renderOrder = -2; g.add(sombra);
  // poças de luz: [x, y, raio x, raio y, força, cor] em medidas da sala
  function ilumina(pocas) {
    lc.globalCompositeOperation = 'source-over'; lc.fillStyle = '#000'; lc.fillRect(0, 0, 1024, 804); lc.globalCompositeOperation = 'lighter'; const e = 1024 / 14;
    for (const [x, y, rx, ry, f, c] of pocas) { lc.save(); lc.translate((x + 7) * e, (4.5 - (y - g.position.y)) * e); lc.scale(rx * e / 100, ry * e / 100); const r = lc.createRadialGradient(0, -30, 0, 0, 0, 100); for (const [p, a] of [[0, 1], [0.3, 0.62], [0.6, 0.24], [0.85, 0.05], [1, 0]]) r.addColorStop(p, `rgba(${c[0]},${c[1]},${c[2]},${a * f})`); lc.fillStyle = r; lc.fillRect(-100, -100, 200, 200); lc.restore(); }
    lt.needsUpdate = true;
  }
  return { g, tinta: muro.material.color, ilumina, luz: (k) => { muro.material.lightMapIntensity = k; } };
}

// Parede de vidro atrás de tudo, com a cidade (cidade.js) e um caixilho déco: montantes de aço com friso de latão, uma
// travessa na altura do móvel e capitéis em degraus.
function janela() {
  const g = new THREE.Group(), aco = std({ color: 0x22343b, metalness: 0.25, roughness: 0.5 }), latao = std({ color: 0x8f6e38, metalness: 1, roughness: 0.42 }), m4 = new THREE.Matrix4(), cid = criaCidade(); g.add(cid.g);
  const barra = (h, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, h, z), mat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const barras = [barra(0.07, 0.08, aco), barra(0.07, 0.08, aco), barra(0.03, 0.05, aco)], frisos = [barra(0.011, 0.006, latao), barra(0.008, 0.006, latao)];
  const N = 9, mont = new THREE.InstancedMesh(new THREE.BoxGeometry(0.036, 1, 0.05), aco, N), fio = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 1, 0.006), latao, N), cap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.056), latao, N * 3); mont.castShadow = true; g.add(mont, fio, cap);
  return {
    g,
    medida(w, h, trav) {
      cid.medida(w, h); barras[0].scale.x = barras[1].scale.x = w + 0.1; barras[2].scale.x = w; barras[0].position.set(0, h / 2, 0); barras[1].position.set(0, -h / 2, 0); barras[2].position.set(0, trav, 0); for (const f of frisos) f.scale.x = w; frisos[0].position.set(0, -h / 2 + 0.032, 0.042); frisos[1].position.set(0, trav, 0.027);
      // montantes simétricos, com um vão livre no meio, atrás de quem está no sofá
      const vao = 1.5, xs = []; for (let x = vao / 2 + 0.35; x < w / 2; x += vao) xs.push(x, -x); xs.push(w / 2, -w / 2);
      for (let i = 0; i < N; i++) { const x = xs[i], on = x !== undefined; mont.setMatrixAt(i, m4.makeScale(1, on ? h : 1e-4, 1).setPosition(x || 0, 0, 0)); fio.setMatrixAt(i, m4.makeScale(1, on ? h : 1e-4, 1).setPosition(x || 0, 0, 0.027)); for (let j = 0; j < 3; j++) cap.setMatrixAt(i * 3 + j, m4.makeScale(on ? 0.11 - j * 0.028 : 1e-4, 0.014, 1).setPosition(x || 0, trav - 0.024 - j * 0.018, 0)); }
      for (const q of [mont, fio, cap]) { q.instanceMatrix.needsUpdate = true; q.computeBoundingSphere(); }
    },
    anda: (...a) => cid.anda(...a),
  };
}

function letreiro() {
  const g = new THREE.Group(), caixa = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.19, 0.07, 3, 0.02), std({ color: 0x15191a, metalness: 0.7, roughness: 0.45 })); caixa.castShadow = true; g.add(caixa);
  const t = canvasTex(512, 160), mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const pinta = () => { const c = t.image.getContext('2d'); c.fillStyle = '#3a0705'; c.fillRect(0, 0, 512, 160); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 128px ' + FONTE; if ('letterSpacing' in c) c.letterSpacing = '14px'; c.fillText('NO AR', 263, 88); t.needsUpdate = true; };
  pinta(); if (document.fonts && document.fonts.load) document.fonts.load('700 128px "Brainshow Caps"').then(pinta).catch(() => {});
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.135), mat); face.position.z = 0.0372; g.add(face);
  const aro = new THREE.Mesh(new RoundedBoxGeometry(0.476, 0.166, 0.016, 4, 0.008), std({ color: 0xa67c3e, metalness: 1, roughness: 0.3 })); aro.position.z = 0.028; g.add(aro);
  return { g, mat, k: 0 };
}

// Mostrador de frequência, de dígitos verdes, como o de um sintonizador dos anos 90.
function frequencia() {
  const g = new THREE.Group(), caixa = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.19, 0.07, 3, 0.02), std({ color: 0x15191a, metalness: 0.7, roughness: 0.45 })); caixa.castShadow = true; g.add(caixa);
  const t = canvasTex(512, 160), mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const pinta = () => { const c = t.image.getContext('2d'); c.fillStyle = '#04120c'; c.fillRect(0, 0, 512, 160); c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '700 120px ' + FONTE; if ('letterSpacing' in c) c.letterSpacing = '8px'; c.fillStyle = 'rgba(60,255,150,.09)'; c.fillText('888.8', 26, 88); c.fillStyle = '#4dff9a'; c.fillText('107.9', 26, 88); c.font = '700 40px ' + FONTE; if ('letterSpacing' in c) c.letterSpacing = '3px'; c.fillText('FM', 372, 56); c.fillStyle = '#ffb040'; c.font = '700 30px ' + FONTE; c.fillText('STEREO', 372, 108); t.needsUpdate = true; };
  pinta(); if (document.fonts && document.fonts.load) document.fonts.load('700 120px "Brainshow Caps"').then(pinta).catch(() => {});
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.135), mat); face.position.z = 0.036; g.add(face);
  return { g, mat };
}

// Microfone de locutor: cilindro com espuma, garfo e braço articulado de molas que entra pelo lado da tela.
function microfone() {
  const g = new THREE.Group(), preto = std({ color: 0x15181b, metalness: 0.7, roughness: 0.42 }), cromo = std({ color: 0xc3c9ca, metalness: 1, roughness: 0.24 });
  const cab = new THREE.Group(); cab.rotation.z = -1.05; g.add(cab);
  const esp = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.06, 8, 20), std({ color: 0x23262b, roughness: 1, metalness: 0 })); esp.position.y = 0.075; esp.castShadow = true; cab.add(esp);
  const corpo = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 24), preto); corpo.position.y = -0.045; corpo.castShadow = true; cab.add(corpo);
  for (const y of [0.012, -0.11]) { const a = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.004, 8, 28), cromo); a.rotation.x = Math.PI / 2; a.position.y = y; cab.add(a); }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), luz(1.8, 0.2, 0.15)); led.position.set(0, -0.02, 0.037); cab.add(led);
  // braço: dois segmentos de barra dupla com mola, subindo para fora da tela
  const seg = (x0, y0, x1, y1) => { const d = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), s = new THREE.Group(); s.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.03); s.rotation.z = a; for (const o of [-0.011, 0.011]) { const b = new THREE.Mesh(new THREE.BoxGeometry(d, 0.007, 0.012), preto); b.position.y = o; b.castShadow = true; s.add(b); } const mola = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, d * 0.55, 8), cromo); mola.rotation.z = Math.PI / 2; mola.position.y = 0.024; s.add(mola); g.add(s); const j = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 14), cromo); j.rotation.x = Math.PI / 2; j.position.set(x1, y1, -0.03); g.add(j); };
  seg(-0.03, -0.09, -0.3, 0.32); seg(-0.3, 0.32, -0.95, 0.12);
  g.scale.setScalar(1.15); return { g, led };
}

// Mesa de som: móvel de nogueira com tampo inclinado de laca. Oito canais, um por pessoa da chamada: a coluna de luz é a voz
// dela e o cursor de latão anda sozinho atrás. Em cima, dois ponteiros grandes acesos por trás: a sala e a música.
const CANAIS = 8, LUZES = 9;
function mesaDeSom() {
  const g = new THREE.Group(), latao = std({ color: 0xb98f4c, metalness: 1, roughness: 0.26 }), latao2 = std({ color: 0x7a5626, metalness: 1, roughness: 0.42 }), laca = new THREE.MeshPhysicalMaterial({ color: 0x140d09, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.09 }), esmalte = new THREE.MeshPhysicalMaterial({ color: 0x174652, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.09 }), pau = madeira(null, [0.4, 0.5], { cor: 0x9a7462, rug: 0.5, verniz: 0.4, ripas: true }), fenda = new THREE.MeshBasicMaterial({ color: 0x030201 }), L = 0.52;
  const poe = (pai, geo, mat, x, y, z, s = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = s; pai.add(m); return m; };
  // corpo e tampo inclinado
  poe(g, new RoundedBoxGeometry(L - 0.02, 2.6, 0.34, 2, 0.008), pau, 0, -0.215 - 1.3, 0.02); poe(g, new RoundedBoxGeometry(L + 0.012, 0.012, 0.4, 3, 0.005), latao, 0, -0.215, 0.02); for (const s of [-1, 1]) poe(g, new RoundedBoxGeometry(0.006, 1.6, 0.006, 1, 0.002), latao, s * (L / 2 - 0.05), -0.235 - 0.8, 0.193);
  { const s = new THREE.Shape(); s.moveTo(-0.17, 0.05); s.lineTo(-0.17, -0.21); s.lineTo(0.215, -0.21); s.lineTo(0.215, -0.186); s.lineTo(-0.045, 0.05); s.closePath(); const m = poe(g, new THREE.ExtrudeGeometry(s, { depth: L - 0.028, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }), esmalte, L / 2 - 0.014, 0, 0); m.rotation.y = -Math.PI / 2; }
  for (const s of [-1, 1]) { const q = new THREE.Shape(); q.moveTo(-0.185, 0.066); q.lineTo(-0.185, -0.209); q.lineTo(0.23, -0.209); q.lineTo(0.23, -0.178); q.lineTo(-0.036, 0.066); q.closePath(); const m = poe(g, new THREE.ExtrudeGeometry(q, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }), pau, s * (L / 2) + 0.007, 0, 0); m.rotation.y = -Math.PI / 2; }
  const T = new THREE.Group(), ang = Math.atan2(0.236, 0.26); T.position.set(0, -0.068, 0.085); T.rotation.x = -(Math.PI / 2 - ang); g.add(T); poe(T, new RoundedBoxGeometry(L - 0.05, 0.322, 0.008, 2, 0.003), laca, 0, 0, 0.006); const zT = 0.0105;
  const leds = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.017, 0.0088), new THREE.MeshBasicMaterial({ toneMapped: false }), (CANAIS + 1) * LUZES), m4 = new THREE.Matrix4(), cursores = [], xs = []; T.add(leds); leds.frustumCulled = false;
  for (let c = 0; c <= CANAIS; c++) {
    const mestre = c === CANAIS, x = mestre ? 0.196 : -0.2 + c * 0.0465; xs.push(x); for (let i = 0; i < LUZES; i++) { m4.makeTranslation(x, 0.045 + i * 0.0122, zT + 0.0005); leds.setMatrixAt(c * LUZES + i, m4); leds.setColorAt(c * LUZES + i, new THREE.Color(0, 0, 0)); }
    const k = poe(T, new THREE.CylinderGeometry(0.0095, 0.0115, 0.013, 24), mestre ? std({ color: 0x8e0f08, roughness: 0.35 }) : latao, x, 0.019, zT + 0.006); k.rotation.x = Math.PI / 2; poe(k, new THREE.BoxGeometry(0.0018, 0.0015, 0.008), fenda, 0, 0.007, -0.004, false).rotation.y = 0; k.rotation.y = (c * 1.7) % 1.6 - 0.8;
    poe(T, new RoundedBoxGeometry(0.0045, 0.128, 0.002, 1, 0.0008), fenda, x, -0.075, zT, false); const f = new THREE.Group(); f.position.set(x, -0.1, zT + 0.006); poe(f, new RoundedBoxGeometry(mestre ? 0.036 : 0.026, 0.0155, 0.012, 3, 0.004), mestre ? std({ color: 0x8e0f08, roughness: 0.35 }) : latao, 0, 0, 0); poe(f, new THREE.PlaneGeometry(mestre ? 0.03 : 0.021, 0.0022), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), 0, 0, 0.0063, false); T.add(f); cursores.push(f);
  }
  poe(T, new RoundedBoxGeometry(0.0022, 0.29, 0.002, 1, 0.0008), latao2, 0.1655, 0, zT, false);
  // ponte dos ponteiros
  poe(g, new RoundedBoxGeometry(L + 0.004, 0.196, 0.1, 4, 0.014), laca, 0, 0.148, -0.115); poe(g, new RoundedBoxGeometry(L + 0.016, 0.01, 0.112, 3, 0.004), latao, 0, 0.249, -0.115); poe(g, new RoundedBoxGeometry(L + 0.012, 0.008, 0.108, 3, 0.003), latao, 0, 0.053, -0.115);
  const ct = canvasTex(512, 300), q = ct.image.getContext('2d'); { const v = q.createRadialGradient(256, 300, 20, 256, 300, 340); v.addColorStop(0, '#ffdc9c'); v.addColorStop(0.55, '#e39a3e'); v.addColorStop(1, '#6a3410'); q.fillStyle = v; q.fillRect(0, 0, 512, 300); q.translate(256, 292); q.lineCap = 'round'; for (let i = 0; i <= 20; i++) { const a = Math.PI * (1.17 + 0.66 * i / 20), b = i % 5 === 0; q.strokeStyle = i > 15 ? '#a01408' : '#2a1206'; q.lineWidth = b ? 9 : 4; q.beginPath(); q.moveTo(Math.cos(a) * 206, Math.sin(a) * 206); q.lineTo(Math.cos(a) * (b ? 246 : 228), Math.sin(a) * (b ? 246 : 228)); q.stroke(); } q.lineWidth = 6; q.strokeStyle = '#2a1206'; q.beginPath(); q.arc(0, 0, 196, Math.PI * 1.17, Math.PI * 1.62); q.stroke(); q.strokeStyle = '#a01408'; q.lineWidth = 11; q.beginPath(); q.arc(0, 0, 196, Math.PI * 1.67, Math.PI * 1.83); q.stroke(); ct.needsUpdate = true; }
  const luzVu = new THREE.MeshBasicMaterial({ map: ct }), agulhas = [], W = 0.21, H = 0.123; for (const x of [-0.122, 0.122]) { const a = new THREE.Group(); a.position.set(x, 0.151, -0.064); g.add(a); poe(a, new RoundedBoxGeometry(W + 0.026, H + 0.026, 0.02, 4, 0.0095), latao, 0, 0, 0); poe(a, new THREE.PlaneGeometry(W, H), luzVu, 0, 0, 0.0105, false); const n = new THREE.Group(); n.position.set(0, -H / 2 + 0.003, 0.0125); poe(n, new THREE.PlaneGeometry(0.0026, 0.098), new THREE.MeshBasicMaterial({ color: 0x1c0a04 }), 0, 0.049, 0, false); a.add(n); agulhas.push(n); poe(a, new THREE.CylinderGeometry(0.014, 0.016, 0.008, 28, 1, false, -Math.PI / 2, Math.PI), latao2, 0, -H / 2, 0.013).rotation.x = -Math.PI / 2; }
  g.rotation.y = -0.2; const nv = new Float32Array(CANAIS + 1), al = new Float32Array(CANAIS + 1).fill(0.4), ag = [0, 0], cor = new THREE.Color();
  return { g, anda(dt, t, { vozes = [], som = 0, musica = false, chamada = false }) {
    for (let c = 0; c <= CANAIS; c++) { const tem = c === CANAIS ? chamada : c < vozes.length, quer = !tem || !chamada ? 0 : c === CANAIS ? som : Math.min(1, vozes[c] * 1.25); nv[c] += (quer - nv[c]) * Math.min(1, dt * (quer > nv[c] ? 20 : 5)); const alvo = !tem ? 0.12 : 0.5 + 0.4 * quer; al[c] += (alvo - al[c]) * Math.min(1, dt * 1.6); cursores[c].position.y = -0.133 + 0.112 * al[c];
      for (let i = 0; i < LUZES; i++) { const lig = nv[c] * LUZES > i + 0.35, a = tem && chamada ? 0.1 : 0.03; if (lig) cor.setRGB(i > 7 ? 2 : 1.75, i > 7 ? 0.25 : i > 5 ? 0.62 : 0.98, i > 7 ? 0.1 : 0.28); else cor.setRGB(a, a * 0.55, a * 0.2); leds.setColorAt(c * LUZES + i, cor); } } leds.instanceColor.needsUpdate = true;
    const m = musica && chamada ? 0.45 + 0.3 * Math.abs(Math.sin(t * 5.1)) * Math.abs(Math.sin(t * 1.7 + 1)) : 0; [som, m].forEach((v, i) => { ag[i] += (v - ag[i]) * Math.min(1, dt * 7); agulhas[i].rotation.z = 0.98 - 1.96 * Math.min(1, ag[i]); }); luzVu.color.setScalar(chamada ? 0.95 : 0.3);
  } };
}

// Analisador de espectro na testeira do móvel: colunas de LED verdes, amarelas e vermelhas.
function espectro() {
  const COL = 44, LIN = 5, g = new THREE.Group(), leds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), COL * LIN), m4 = new THREE.Matrix4();
  for (let i = 0; i < COL * LIN; i++) leds.setColorAt(i, new THREE.Color(0, 0, 0)); leds.frustumCulled = false; g.add(leds);
  return { g, leds, COL, LIN, nv: new Float32Array(COL), cor: new THREE.Color(), APAGA: [0.035, 0.06, 0.05], CORES: [[0.2, 1.5, 0.55], [0.2, 1.5, 0.55], [0.25, 1.5, 0.5], [1.6, 1.25, 0.2], [1.8, 0.3, 0.2]],
    medida(larg) { const passo = larg / COL; for (let c = 0; c < COL; c++) for (let l = 0; l < LIN; l++) { m4.makeScale(passo * 0.72, 0.0078, 1); m4.setPosition((c - (COL - 1) / 2) * passo, (l - (LIN - 1) / 2) * 0.0108, 0); leds.setMatrixAt(c * LIN + l, m4); } leds.instanceMatrix.needsUpdate = true; } };
}

// Braço mecânico num trilho do teto: leva o pote de quem entra na chamada da estante para o sofá, e de volta quando sai.
function bracoMecanico() {
  const g = new THREE.Group(), aco = std({ color: 0x2a3138, metalness: 0.9, roughness: 0.35 }), amarelo = std({ color: 0xa8741a, metalness: 0.25, roughness: 0.42 }), cromo = std({ color: 0xc3c9ca, metalness: 1, roughness: 0.22 });
  const trilho = new THREE.Mesh(new THREE.BoxGeometry(14, 0.045, 0.07), aco); trilho.castShadow = true; g.add(trilho);
  const carro = new THREE.Group(); g.add(carro);
  const caixa = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.1, 0.16, 2, 0.02), amarelo); caixa.position.y = -0.04; caixa.castShadow = true; carro.add(caixa);
  const piloto = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), luz(0.3, 1.6, 0.5)); piloto.position.set(0.07, -0.04, 0.085); carro.add(piloto);
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 14), cromo); haste.castShadow = true; carro.add(haste);
  const luva = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 14), aco); carro.add(luva);
  const mao = new THREE.Group(); carro.add(mao);
  const punho = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.05, 0.08, 2, 0.012), amarelo); mao.add(punho);
  const dedos = [-1, 1].map((s) => { const d = new THREE.Group(); d.position.set(s * 0.05, -0.02, 0); const a = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.13, 0.05, 1, 0.006), aco); a.position.y = -0.06; d.add(a); const ponta = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.02, 0.05, 1, 0.006), aco); ponta.position.set(-s * 0.016, -0.125, 0); d.add(ponta); mao.add(d); return { d, s }; });
  let x = -9, y = -0.2, abre = 1, z = 0;
  return { g, casa: -9, alto: 0,
    anda(dt, alvo) {
      const tx = alvo ? alvo.x : this.casa, ty = alvo ? alvo.y + 0.11 - this.alto : -0.22, k = Math.min(1, dt * (alvo ? 9 : 2.4));
      x += (tx - x) * k; y += (ty - y) * Math.min(1, dt * 9); z += ((alvo ? alvo.z : 0) - z) * k; abre += ((alvo && alvo.pega ? 0 : 1) - abre) * Math.min(1, dt * 10);
      carro.position.set(x, 0, z); const comp = Math.max(0.05, -y - 0.05); haste.scale.y = comp; haste.position.y = -0.05 - comp / 2; luva.position.y = y + 0.06; mao.position.y = y + 0.02;
      for (const f of dedos) f.d.rotation.z = f.s * (0.12 + abre * 0.5); piloto.material.color.setRGB(alvo ? 1.8 : 0.3, alvo ? 0.5 : 1.6, 0.4);
    } };
}

// Duas arandelas déco na parede, embaixo da janela: leque em degraus de latão com a luz saindo por baixo e por cima.
function arandela() {
  const g = new THREE.Group(), latao = std({ color: 0x8f6e38, metalness: 1, roughness: 0.45 }), brasa = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 0.62, 0.17), toneMapped: false });
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.075 - i * 0.018, 0.06 - i * 0.018, 0.034, 24, 1, false, -Math.PI / 2, Math.PI), latao); m.position.set(0, -0.034 * i, 0); m.castShadow = true; g.add(m); }
  for (let i = -2; i <= 2; i++) { const h = 0.12 - Math.abs(i) * 0.026, v = new THREE.Mesh(new THREE.BoxGeometry(0.024, h, 0.012), brasa); v.position.set(i * 0.028, 0.02 + h / 2, 0.03 - Math.abs(i) * 0.008); g.add(v); }      // leque de vidro aceso
  for (const [y, r] of [[0.0185, 0.066], [-0.0865, 0.02]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.004, 24, 1, false, -Math.PI / 2, Math.PI), brasa); b.position.y = y; g.add(b); }
  return { g, brasa };
}
// Fachos de sol que entram pela janela e cruzam a sala na diagonal. Uma chapa só, bem de leve, com poeira andando dentro.
function fachosDeSol() {
  const u = { uT: { value: 0 }, uA: { value: 0 }, uCor: { value: new THREE.Color(1, 0.72, 0.42) }, uAsp: { value: 2 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform float uT, uA, uAsp; uniform vec3 uCor;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float faixa(float x, float c, float l) { return smoothstep(l, l * .6, abs(x - c)); }
      void main() {
        float x = vUv.x * uAsp + (vUv.y - 1.) * .95;                                    // coluna do facho: desce para a direita
        float f = faixa(x, uAsp * .08, .13) * .8 + faixa(x, uAsp * .30, .17) + faixa(x, uAsp * .52, .10) * .7;
        f *= .72 + .28 * n(vec2(x * 7. + uT * .02, vUv.y * .7)); f *= .8 + .2 * n(vUv * vec2(uAsp * 6., 6.) + vec2(uT * .05, uT * .03));
        f *= smoothstep(0., .5, vUv.y) * smoothstep(0., .12, vUv.x) * smoothstep(1., .85, vUv.x) * smoothstep(1., .96, vUv.y);
        gl_FragColor = vec4(uCor * f * uA, 1.);
      }` })); m.renderOrder = -1; m.frustumCulled = false; return { m, u };
}

export function createStudio() {
  const group = new THREE.Group(), muro = parede(); group.add(muro.g);
  const vidro = janela(); group.add(vidro.g);
  const noAr = letreiro(); group.add(noAr.g);
  const freq = frequencia(); group.add(freq.g);
  const mic = microfone(); group.add(mic.g);
  const rack = mesaDeSom(); group.add(rack.g);
  const luzes = [arandela(), arandela()]; for (const a of luzes) group.add(a.g);
  const sol = fachosDeSol(); group.add(sol.m); let forca = 1;
  const eq = espectro(); group.add(eq.g); eq.g.visible = false;      // o analisador saiu de cena: piscava demais em cima das cabeças
  const arm = bracoMecanico(); group.add(arm.g);
  return {
    group, braco: (dt, alvo) => arm.anda(dt, alvo), pecas: { noAr: noAr.g, freq: freq.g, mic: mic.g, rack: rack.g, janela: vidro.g, muro: muro.g },
    // edge: meia largura do móvel; top: topo da primeira fileira; beamY: testeira; bottom: pé do móvel; chao: a prateleira mais baixa dos potes; slack: sobra de tela ao lado do móvel
    layout({ edge, top, beamY, bottom, chao, slack, dist, big, wideRow, estante, saguao = false, retrato = false, trilho = 0.62 }) {
      arm.g.visible = !big; arm.alto = beamY + trilho; arm.g.position.set(0, arm.alto, 0.02); arm.casa = -(edge + 0.12 + Math.max(0.3, slack) * 0.5);
      muro.g.position.y = bottom + 0.9; muro.tinta.setHex(big ? 0x8c8c8c : 0xffffff);      // com a tela no meio a parede recua, para sobrar a tela e as cabeças
      const base = chao - 0.34, alto = Math.max(0.5, beamY + 0.95 - base), larg = Math.max(wideRow + 1.2, 2 * (edge + 0.12 + Math.max(0, slack)) * (1 + 1 / Math.max(2, dist)) + 0.6);
      vidro.g.visible = !big; vidro.g.position.set(0, base + alto / 2, -0.9); vidro.medida(larg, alto, beamY + 0.02 - base - alto / 2);
      // arandelas e a luz delas pintada na parede (mapa de luz: não custa nada por quadro); com a tela no meio, um halo atrás da TV
      const ax = edge + 0.17, ay = base - 0.2; luzes.forEach((a, i) => { a.g.visible = !big && !(saguao && !retrato && !i); a.g.position.set((i ? 1 : -1) * ax, ay, -0.93); });
      muro.ilumina(big ? [[0, (top + chao) / 2 - 0.1, 3.1, 1.9, 1, [255, 160, 92]]] : [-1, 1].filter((s) => s > 0 || !saguao || retrato).flatMap((s) => [[s * ax, ay - 0.3, 0.8, 0.85, retrato ? 0.28 : 0.6, [255, 140, 70]], [s * ax, ay + 0.02, 0.34, 0.42, retrato ? 0.4 : 0.9, [255, 176, 100]]]));
      sol.m.visible = !big; sol.m.scale.set(larg, alto + 0.5, 1); sol.m.position.set(0, base + alto / 2 - 0.25, -0.62); sol.u.uAsp.value = larg / (alto + 0.5);
      const folga = !big && !retrato && wideRow > 2;
      noAr.g.visible = folga; noAr.g.position.set(edge + 0.02, beamY + 0.24, -0.9);
      freq.g.visible = false;      // saiu: informação demais no fundo
       freq.g.position.set(edge - 0.33, beamY + 0.3, -0.9);
      mic.g.visible = !big && slack > 0.24 && !estante; mic.g.position.set(-(edge + 0.12 + slack * 0.42), top - 0.82, 0.14);
      rack.g.visible = !big && !retrato && slack > 0.2; rack.g.scale.setScalar(0.86); rack.g.position.set(edge + 0.1 + 0.2 + Math.max(0, slack - 0.3) * 0.5, chao - 0.27 + 0.1, -0.06);
      eq.medida(Math.max(0.6, wideRow - 0.4)); eq.g.position.set(0, beamY, 0.3145);
    },
    // nivel: a voz mais alta da sala (0..1); musica: rádio tocando; ar: programa no ar; chamada: há gente na sala; clima: a folha de luz (clima.js)
    update(t, dt, { nivel = 0, musica = false, ar = false, chamada = false, vozes = [], clima, nome, olho = 0 }) {
      noAr.k += ((ar ? 1 : 0) - noAr.k) * Math.min(1, dt * 6); const e = noAr.k * (ar ? 0.93 + 0.07 * Math.sin(t * 31) : 1); noAr.mat.color.setRGB(0.2 + 2.3 * e, 0.035 + 0.5 * e, 0.03 + 0.34 * e);
      vidro.anda(t, dt, clima.cidade, nome, olho, ar ? 0.46 : 0.6, ar ? 0.004 : 0.0013 * (clima.cidade.foco || 1)); forca += ((ar ? 0.35 : 1) - forca) * Math.min(1, dt * 2); sol.u.uT.value = t; sol.u.uA.value = clima.fachos * forca; sol.u.uCor.value.setRGB(...clima.fachoCor); muro.luz(34 * clima.parede * (0.35 + 0.65 * forca)); for (const a of luzes) a.brasa.color.setRGB(1.15, 0.44, 0.12).multiplyScalar(0.35 + 0.65 * forca);
      const som = chamada ? Math.min(1, nivel * 1.25 + (musica ? 0.22 + Math.abs(Math.sin(t * 5.1)) * 0.2 : 0)) : 0;
      // espectro: cada coluna sobe depressa e cai devagar; parado, uma onda baixa passeia
      for (let c = 0; c < eq.COL; c++) {
        const forma = 0.3 + 0.7 * Math.abs(Math.sin(t * 3.3 + c * 0.83) * Math.sin(t * 1.9 + c * 0.29)), graves = 1 - 0.45 * c / eq.COL;
        const quer = chamada ? Math.max(som * forma * graves * 1.25, 0.1 + 0.08 * Math.sin(t * 1.2 + c * 0.35)) : 0.06 + 0.1 * Math.max(0, Math.sin(t * 0.8 + c * 0.3));
        eq.nv[c] += (quer - eq.nv[c]) * Math.min(1, dt * (quer > eq.nv[c] ? 22 : 5));
        for (let l = 0; l < eq.LIN; l++) { const k = eq.nv[c] * eq.LIN > l + 0.35 ? eq.CORES[l] : eq.APAGA; eq.leds.setColorAt(c * eq.LIN + l, eq.cor.setRGB(k[0], k[1], k[2])); }
      }
      eq.leds.instanceColor.needsUpdate = true;
      rack.anda(dt, t, { vozes, som, musica, chamada });
      mic.led.material.color.setRGB(chamada ? 1.8 : 0.25, 0.2, 0.15);
      freq.mat.color.setScalar(chamada ? 1.25 : 0.5);
    },
  };
}
