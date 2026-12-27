// A sala: uma rádio pirata do futuro. Parede de chapa de metal com tubulação, uma janela larga atrás dos potes que dá
// para uma cidade futurista, espuma acústica, letreiro NO AR e mostrador de frequência. Do lado esquerdo um microfone
// de locutor num braço articulado; do direito um bastidor de som dos anos 80/90 (caixa monitora, toca-fitas duplo,
// CD, equalizador e medidores de LED). Na testeira do móvel, um analisador de espectro de LED.
// A vida vem de pouca coisa: os LEDs e o alto-falante seguem a voz da sala, as fitas giram com a música,
// o NO AR acende com o programa e luzinhas cruzam o céu da cidade.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const std = (o) => new THREE.MeshStandardMaterial(o);
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
const FONTE = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const sorte = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

function chapa() {
  const t = canvasTex(512, 512), g = t.image.getContext('2d'), r = sorte(7);
  g.fillStyle = '#3a4552'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '210,230,255' : '8,12,20'},${0.012 + r() * 0.035})`; g.fillRect(r() * 512, r() * 512, 20 + r() * 90, 1); }
  g.strokeStyle = 'rgba(8,11,16,.85)'; g.lineWidth = 5; g.strokeRect(0, 0, 512, 512); g.beginPath(); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke();
  g.strokeStyle = 'rgba(190,215,240,.13)'; g.lineWidth = 2; g.strokeRect(5, 5, 502, 502);
  for (const [x, y] of [[22, 22], [490, 22], [22, 490], [490, 490], [22, 234], [490, 234], [22, 278], [490, 278], [256, 22], [256, 490]]) { g.fillStyle = 'rgba(12,16,22,.8)'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = 'rgba(200,220,240,.25)'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 2, 0, 7); g.fill(); }
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function espuma() {
  const t = canvasTex(128, 128), g = t.image.getContext('2d'); g.fillStyle = '#15171b'; g.fillRect(0, 0, 128, 128);
  const tri = (cor, a, b, c) => { g.fillStyle = cor; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.fill(); };
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 32 + 16, cy = y * 32 + 16; tri('#3a3e46', [cx - 16, cy - 16], [cx + 16, cy - 16], [cx, cy]); tri('#262a31', [cx - 16, cy - 16], [cx - 16, cy + 16], [cx, cy]); tri('#1b1e24', [cx + 16, cy - 16], [cx + 16, cy + 16], [cx, cy]); tri('#101216', [cx - 16, cy + 16], [cx + 16, cy + 16], [cx, cy]); }
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// A cidade lá fora, em camadas: cada uma é uma faixa de torres, cúpulas e anéis (desenho próprio) com fundo transparente,
// que se repete para os lados. As de trás são mais claras e fora de foco; todas deslizam devagar, cada uma na sua velocidade.
function faixa(semente, cor, alto, larg, borr, janelas, tubos) {
  const W = 1024, H = 320, t = canvasTex(W, H), g = t.image.getContext('2d'), r = sorte(semente);
  g.clearRect(0, 0, W, H); g.filter = `blur(${borr}px)`;
  if (tubos) { g.strokeStyle = 'rgba(150,235,255,.55)'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 150); g.bezierCurveTo(W * 0.3, 70, W * 0.7, 230, W, 150); g.stroke(); }
  for (let x = 6; x < W - 30;) {
    const w = Math.min(W - 6 - x, larg * (0.5 + r())), h = alto * (0.35 + r() * 0.9), y = H - h, tipo = r(); g.fillStyle = cor;
    g.fillRect(x, y, w, h + 10);
    if (tipo < 0.3) { g.beginPath(); g.arc(x + w / 2, y, w / 2, Math.PI, 0); g.fill(); g.fillRect(x + w / 2 - 1.5, y - w / 2 - 26, 3, 28); }
    else if (tipo < 0.55) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + w / 2, y - w * 1.3); g.lineTo(x + w, y); g.fill(); }
    else if (tipo < 0.75) { g.beginPath(); g.ellipse(x + w / 2, y + h * 0.25, w * 0.8, 7, 0, 0, 7); g.fill(); g.fillRect(x + w / 2 - 1.5, y - 34, 3, 36); }
    if (janelas) for (let j = 0; j < h / 9; j++) for (let i = 0; i < w / 9 - 1; i++) if (r() < janelas) { g.fillStyle = r() < 0.75 ? 'rgba(255,214,128,.95)' : 'rgba(120,240,255,.95)'; g.fillRect(x + 4 + i * 9, y + 6 + j * 9, 3.6, 4.6); }
    x += w + 4 + r() * larg * 0.5;
  }
  g.filter = 'none'; t.wrapS = THREE.RepeatWrapping; return t;
}

function parede() {
  const g = new THREE.Group(), Z = -0.95, tt = chapa(); tt.repeat.set(14 / 1.15, 11 / 1.15);
  const muro = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), std({ map: tt, roughness: 0.5, metalness: 0.75, color: 0x8f98a4 })); muro.position.set(0, -1, Z); muro.receiveShadow = true; g.add(muro);
  // tubulação na parte de baixo
  const flange = std({ color: 0x2a3038, metalness: 0.9, roughness: 0.4 });
  const cano = (y, raio, cor, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, 14, 14), std({ color: cor, metalness: 0.85, roughness: 0.35 })); m.rotation.z = Math.PI / 2; m.position.set(0, y, Z + z); m.castShadow = m.receiveShadow = true; g.add(m); for (let i = -6; i <= 6; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(raio * 1.35, raio * 1.35, 0.035, 14), flange); f.rotation.z = Math.PI / 2; f.position.set(i * 1.07 + raio * 6, y, Z + z); g.add(f); } };
  cano(-0.66, 0.03, 0x4a535d, 0.06); cano(-0.9, 0.018, 0x4a535d, 0.04);
  // luz colorida lambendo a parede: magenta de um lado, ciano do outro
  const mancha = (cor, x, y, s) => { const t = canvasTex(128, 128), c = t.image.getContext('2d'), gr = c.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, cor); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.position.set(x, y, Z + 0.09); m.renderOrder = -1; g.add(m); return m; };
  const manchas = [mancha('rgba(255,40,170,.2)', -2.3, -0.2, 4.6), mancha('rgba(30,220,255,.15)', 2.4, 1.0, 4.6)];
  const st = canvasTex(256, 256), sc = st.image.getContext('2d'), gr = sc.createRadialGradient(128, 140, 30, 128, 140, 190); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(0,0,0,.2)'); gr.addColorStop(1, 'rgba(0,0,0,.82)'); sc.fillStyle = gr; sc.fillRect(0, 0, 256, 256);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 6.5), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false })); sombra.position.set(0, 0.6, Z + 0.1); sombra.renderOrder = -2; g.add(sombra);
  return { g, manchas };
}

// Parede de vidro atrás de tudo: céu que segue a hora, estrelas, um planeta com anel, três camadas de cidade deslizando,
// trânsito de luzinhas em várias alturas e dois holofotes varrendo o céu à noite.
function janela() {
  const g = new THREE.Group(), aco = std({ color: 0x1c2229, metalness: 0.9, roughness: 0.38 }), basico = (o) => new THREE.MeshBasicMaterial(Object.assign({ toneMapped: false, transparent: true, depthWrite: false }, o));
  const ceuGeo = new THREE.PlaneGeometry(1, 1); ceuGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 3));
  const ceu = new THREE.Mesh(ceuGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); ceu.position.z = -0.03; g.add(ceu);
  const et = canvasTex(512, 256), ec = et.image.getContext('2d'), r = sorte(5); ec.clearRect(0, 0, 512, 256); for (let i = 0; i < 150; i++) { ec.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.7})`; const s = 0.8 + r() * 1.6; ec.fillRect(r() * 512, r() * 256, s, s); }
  const estrelas = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), basico({ map: et })); estrelas.position.z = -0.028; g.add(estrelas);
  const at = canvasTex(256, 256), ac = at.image.getContext('2d'); ac.clearRect(0, 0, 256, 256); const gp = ac.createRadialGradient(108, 108, 6, 128, 128, 70); gp.addColorStop(0, '#fff1d6'); gp.addColorStop(1, '#ffb98a'); ac.fillStyle = gp; ac.beginPath(); ac.arc(128, 128, 66, 0, 7); ac.fill(); ac.strokeStyle = 'rgba(255,230,200,.7)'; ac.lineWidth = 6; ac.beginPath(); ac.ellipse(128, 128, 116, 22, -0.3, 0, 7); ac.stroke();
  const astro = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), basico({ map: at })); astro.position.z = -0.026; g.add(astro);
  const fachos = [0, 1].map((i) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -0.07, 1, 0, 0.07, 1, 0]), 3)); const m = new THREE.Mesh(geo, basico({ color: i ? 0x8fe8ff : 0xffd9a0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.position.z = -0.024; g.add(m); return m; });
  const camadas = [[faixa(31, '#6f4488', 150, 46, 5, 0, false), 0.005, 0.62], [faixa(47, '#472e6e', 205, 62, 3.5, 0.035, false), 0.011, 0.8], [faixa(59, '#231640', 130, 84, 2.2, 0.05, false), 0.022, 1]].map(([map, v, alt], i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), basico({ map })); m.position.z = -0.022 + i * 0.004; m.renderOrder = i - 6; g.add(m); return { m, v, alt }; });
  const N = 8, carros = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.024, 0.007), basico({}), N), m4 = new THREE.Matrix4(), cor = new THREE.Color(), pista = [];
  for (let i = 0; i < N; i++) { const faixaY = Math.floor(r() * 5); pista.push({ y: 0.2 + faixaY * 0.13 + r() * 0.02, v: (0.03 + r() * 0.07) * (faixaY % 2 ? 1 : -1), f: r(), s: 0.7 + r() * 0.8 }); carros.setColorAt(i, cor.setRGB(...(r() < 0.6 ? [1.7, 1.35, 0.8] : r() < 0.5 ? [0.7, 1.6, 1.8] : [1.8, 0.5, 0.7]))); }
  carros.position.z = -0.008; carros.frustumCulled = false; g.add(carros);
  const barras = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.08), aco); m.castShadow = true; g.add(m); return m; });
  const montantes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 1, 0.05), aco, 12); g.add(montantes);
  const NOITE = [[0.03, 0.03, 0.13], [0.5, 0.13, 0.42]], TARDE = [[0.16, 0.1, 0.38], [1.05, 0.5, 0.42]], DIA = [[0.2, 0.5, 0.85], [1.0, 0.82, 0.7]], mist = (a, b, k) => a + (b - a) * k;
  let w = 1, h = 1;
  return {
    g,
    medida(larg, alto) {
      w = larg; h = alto; for (const m of [ceu, estrelas]) m.scale.set(w, h, 1); estrelas.material.map.repeat.set(1, 1);
      for (const c of camadas) { const a = h * c.alt; c.m.scale.set(w, a, 1); c.m.position.y = -h / 2 + a / 2; c.m.material.map.repeat.x = w / (a * 3.2); }
      astro.position.set(w * 0.19, h * 0.16, -0.026); const s = Math.min(0.6, h * 0.42); astro.scale.set(s / 0.5, s / 0.5, 1);
      fachos.forEach((f, i) => { f.position.x = (i ? 0.31 : -0.24) * w; f.position.y = -h / 2; f.scale.set(1, h * 1.1, 1); });
      barras[0].scale.x = w + 0.1; barras[0].position.set(0, h / 2, 0); barras[1].scale.x = w + 0.1; barras[1].position.set(0, -h / 2, 0);
      const n = Math.min(12, Math.max(2, Math.round(w / 1.9) + 1)); for (let i = 0; i < 12; i++) { m4.makeScale(1, i < n ? h : 0.0001, 1); m4.setPosition(-w / 2 + i * w / (n - 1), 0, 0); montantes.setMatrixAt(i, m4); } montantes.instanceMatrix.needsUpdate = true;
    },
    anda(t, dt, dia) {
      // céu: noite, fim de tarde e dia claro
      const k1 = Math.min(1, dia * 2), k2 = Math.max(0, dia * 2 - 1), col = ceu.geometry.attributes.color;
      for (let i = 0; i < 4; i++) { const q = i < 2 ? 0 : 1; for (let j = 0; j < 3; j++) col.array[i * 3 + j] = 0.78 * mist(mist(NOITE[q][j], TARDE[q][j], k1), DIA[q][j], k2); } col.needsUpdate = true;
      estrelas.material.opacity = Math.max(0, 1 - dia * 2.2); astro.material.opacity = 0.55 + 0.45 * (1 - k2);
      camadas.forEach((c, i) => { c.m.material.map.offset.x += c.v * dt; const b = 0.62 + 0.45 * dia; c.m.material.color.setRGB(b, b, b); });
      fachos.forEach((f, i) => { f.rotation.z = Math.sin(t * (0.13 + i * 0.05) + i * 2) * 0.55; f.material.opacity = 0; });
      for (let i = 0; i < N; i++) { const p = pista[i], u = ((t * p.v + p.f) % 1 + 1) % 1; m4.makeScale(p.s, p.s, 1); m4.setPosition((u - 0.5) * w, -h / 2 + p.y * h + Math.sin(t * 0.5 + i) * 0.006, 0); carros.setMatrixAt(i, m4); } carros.instanceMatrix.needsUpdate = true;
    },
  };
}

function letreiro() {
  const g = new THREE.Group(), caixa = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.19, 0.07, 3, 0.02), std({ color: 0x15191a, metalness: 0.7, roughness: 0.45 })); caixa.castShadow = true; g.add(caixa);
  const t = canvasTex(512, 160), mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const pinta = () => { const c = t.image.getContext('2d'); c.fillStyle = '#3a0705'; c.fillRect(0, 0, 512, 160); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 128px ' + FONTE; if ('letterSpacing' in c) c.letterSpacing = '14px'; c.fillText('NO AR', 263, 88); t.needsUpdate = true; };
  pinta(); if (document.fonts && document.fonts.load) document.fonts.load('700 128px "Brainshow Caps"').then(pinta).catch(() => {});
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.135), mat); face.position.z = 0.036; g.add(face);
  const aro = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.16, 0.012, 2, 0.006), std({ color: 0x8d99a3, metalness: 1, roughness: 0.3 })); aro.position.z = 0.028; g.add(aro);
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

// Bastidor de som: caixa monitora em cima, toca-fitas duplo, CD, equalizador gráfico e amplificador com barras de LED.
function bastidor() {
  const g = new THREE.Group(), preto = std({ color: 0x14171a, metalness: 0.6, roughness: 0.55 }), painel = std({ color: 0x23272c, metalness: 0.8, roughness: 0.42 }), cromo = std({ color: 0xc3c9ca, metalness: 1, roughness: 0.25 }), botao = std({ color: 0x0c0d0f, metalness: 0.3, roughness: 0.4 });
  const corpo = new THREE.Mesh(new RoundedBoxGeometry(0.42, 3.2, 0.3, 2, 0.012), preto); corpo.position.y = -1.6; corpo.castShadow = corpo.receiveShadow = true; g.add(corpo);
  const face = (y, h) => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.4, h, 0.012, 2, 0.004), painel); m.position.set(0, y, 0.152); g.add(m); for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 8), cromo); p.rotation.x = Math.PI / 2; p.position.set(sx * 0.188, y + sy * (h / 2 - 0.012), 0.16); g.add(p); } };
  // caixa monitora
  const caixa = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.36, 0.24, 3, 0.02), std({ color: 0x1b1e22, roughness: 0.75, metalness: 0.1 })); caixa.position.set(-0.02, 0.18, 0.01); caixa.castShadow = true; g.add(caixa);
  const aroW = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 10, 36), botao); aroW.position.set(-0.02, 0.13, 0.131); g.add(aroW);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.035, 36, 1, true), std({ color: 0xe9e6dc, roughness: 0.8, side: THREE.DoubleSide })); cone.rotation.x = -Math.PI / 2; cone.position.set(-0.02, 0.13, 0.118); g.add(cone);
  const calota = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 12), botao); calota.scale.z = 0.5; calota.position.set(-0.02, 0.13, 0.104); g.add(calota);
  const tw = new THREE.Mesh(new THREE.SphereGeometry(0.022, 18, 10), std({ color: 0x8d99a3, metalness: 1, roughness: 0.3 })); tw.scale.z = 0.5; tw.position.set(-0.02, 0.295, 0.128); g.add(tw);
  const aroT = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 8, 24), botao); aroT.position.set(-0.02, 0.295, 0.131); g.add(aroT);
  const piloto = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), luz(0.3, 1.6, 0.6)); piloto.position.set(0.1, 0.03, 0.131); g.add(piloto);
  // toca-fitas duplo
  face(-0.095, 0.17);
  const fitas = [];
  for (const x of [-0.1, 0.1]) {
    const vid = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.085, 0.006, 2, 0.006), std({ color: 0x07090b, metalness: 0.4, roughness: 0.15 })); vid.position.set(x, -0.08, 0.16); g.add(vid);
    const k7 = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.062), std({ color: x < 0 ? 0xe8d8a0 : 0xd9dde0, roughness: 0.6 })); k7.position.set(x, -0.08, 0.1635); g.add(k7);
    for (const dx of [-0.03, 0.03]) { const c = new THREE.Group(); c.position.set(x + dx, -0.082, 0.1645); c.add(new THREE.Mesh(new THREE.CircleGeometry(0.017, 20), new THREE.MeshBasicMaterial({ color: 0x1a120c }))); for (let i = 0; i < 6; i++) { const dente = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.008), new THREE.MeshBasicMaterial({ color: 0xe8e8e0 })); dente.position.set(Math.cos(i * 1.047) * 0.008, Math.sin(i * 1.047) * 0.008, 0.0005); dente.rotation.z = i * 1.047 + Math.PI / 2; c.add(dente); } g.add(c); if (x < 0) fitas.push(c); }
  }
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.014, 0.012, 1, 0.003), i === 2 ? std({ color: 0xb3261c, roughness: 0.4 }) : cromo); b.position.set(-0.075 + i * 0.03, -0.158, 0.162); g.add(b); }
  // CD
  face(-0.25, 0.1);
  const gaveta = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.018, 0.01, 1, 0.003), botao); gaveta.position.set(-0.095, -0.235, 0.16); g.add(gaveta);
  const ct = canvasTex(256, 86), cc = ct.image.getContext('2d'); cc.fillStyle = '#03140d'; cc.fillRect(0, 0, 256, 86); cc.fillStyle = '#45f0a0'; cc.font = '700 60px ' + FONTE; cc.textBaseline = 'middle'; cc.fillText('07  3:41', 14, 48); cc.fillStyle = '#ffb040'; cc.font = '700 26px ' + FONTE; cc.fillText('CD', 210, 26);
  const cd = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.05), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })); cd.position.set(0.1, -0.24, 0.1595); g.add(cd);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 12), cromo); b.rotation.x = Math.PI / 2; b.position.set(-0.16 + i * 0.03, -0.275, 0.162); g.add(b); }
  // equalizador gráfico: trilhos e cursores com ponta acesa
  face(-0.385, 0.15);
  for (let i = 0; i < 10; i++) { const x = -0.158 + i * 0.035, y = -0.385 + Math.sin(i * 0.7 + 0.4) * 0.03, tr = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.1, 0.002), botao); tr.position.set(x, -0.385, 0.159); g.add(tr); const k = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.01, 0.012, 1, 0.003), cromo); k.position.set(x, y, 0.164); g.add(k); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.004), luz(1.6, 0.3, 0.2)); p.position.set(x, y, 0.1705); g.add(p); }
  // amplificador: duas barras de LED deitadas
  face(-0.535, 0.12);
  const N = 14, leds = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.0155, 0.022), new THREE.MeshBasicMaterial({ toneMapped: false }), N * 2), m4 = new THREE.Matrix4();
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) { m4.makeTranslation(-0.165 + i * 0.0195, -0.512 - c * 0.034, 0.1595); leds.setMatrixAt(c * N + i, m4); leds.setColorAt(c * N + i, new THREE.Color(0, 0, 0)); } g.add(leds);
  const vol = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.024, 28), cromo); vol.rotation.x = Math.PI / 2; vol.position.set(0.145, -0.53, 0.168); g.add(vol);
  // grade de ventilação
  for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.006, 0.004), botao); f.position.set(0, -0.64 - i * 0.022, 0.153); g.add(f); }
  g.rotation.y = -0.22;
  return { g, fitas, leds, N, cone, piloto, cd, a: [0, 0], cor: new THREE.Color() };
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
  const g = new THREE.Group(), aco = std({ color: 0x2a3138, metalness: 0.9, roughness: 0.35 }), amarelo = std({ color: 0xe8b21e, metalness: 0.4, roughness: 0.45 }), cromo = std({ color: 0xc3c9ca, metalness: 1, roughness: 0.22 });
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

export function createStudio() {
  const group = new THREE.Group(), muro = parede(); group.add(muro.g);
  const vidro = janela(); group.add(vidro.g);
  const noAr = letreiro(); group.add(noAr.g);
  const freq = frequencia(); group.add(freq.g);
  const mic = microfone(); group.add(mic.g);
  const rack = bastidor(); group.add(rack.g);
  const eq = espectro(); group.add(eq.g); eq.g.visible = false;      // o analisador saiu de cena: piscava demais em cima das cabeças
  const arm = bracoMecanico(); group.add(arm.g);
  return {
    group, braco: (dt, alvo) => arm.anda(dt, alvo), pecas: { noAr: noAr.g, freq: freq.g, mic: mic.g, rack: rack.g, janela: vidro.g, muro: muro.g },
    // edge: meia largura do móvel; top: topo da primeira fileira; beamY: testeira; bottom: pé do móvel; chao: a prateleira mais baixa dos potes; slack: sobra de tela ao lado do móvel
    layout({ edge, top, beamY, bottom, chao, slack, dist, big, wideRow, estante, trilho = 0.62 }) {
      arm.g.visible = !big; arm.alto = beamY + trilho; arm.g.position.set(0, arm.alto, 0.02); arm.casa = -(edge + 0.12 + Math.max(0.3, slack) * 0.5);
      muro.g.position.y = bottom + 0.9;
      const base = chao - 0.34, alto = Math.max(0.5, beamY + 0.02 - base), larg = Math.max(wideRow + 1.2, 2 * (edge + 0.12 + Math.max(0, slack)) * (1 + 1 / Math.max(2, dist)) + 0.6);
      vidro.g.visible = !big; vidro.g.position.set(0, base + alto / 2, -0.9); vidro.medida(larg, alto);
      const folga = !big && wideRow > 2.3;
      noAr.g.visible = folga; noAr.g.position.set(-(edge - 0.3), beamY + 0.3, -0.9);
      freq.g.visible = false;      // saiu: informação demais no fundo
       freq.g.position.set(edge - 0.33, beamY + 0.3, -0.9);
      mic.g.visible = !big && slack > 0.24 && !estante; mic.g.position.set(-(edge + 0.12 + slack * 0.42), top - 0.82, 0.14);
      rack.g.visible = !big && slack > 0.2; rack.g.scale.setScalar(0.8); rack.g.position.set(edge + 0.1 + 0.18 + Math.max(0, slack - 0.3) * 0.5, top - 0.62, -0.12);
      eq.medida(Math.max(0.6, wideRow - 0.4)); eq.g.position.set(0, beamY, 0.3145);
    },
    // nivel: a voz mais alta da sala (0..1); musica: rádio tocando; ar: programa no ar; chamada: há gente na sala; dia: 0 noite, 1 dia claro
    update(t, dt, { nivel = 0, musica = false, ar = false, chamada = false, dia = 0.5 }) {
      noAr.k += ((ar ? 1 : 0) - noAr.k) * Math.min(1, dt * 6); const e = noAr.k * (ar ? 0.93 + 0.07 * Math.sin(t * 31) : 1); noAr.mat.color.setRGB(0.2 + 2.3 * e, 0.035 + 0.5 * e, 0.03 + 0.34 * e);
      vidro.anda(t, dt, dia);
      const som = chamada ? Math.min(1, nivel * 1.25 + (musica ? 0.22 + Math.abs(Math.sin(t * 5.1)) * 0.2 : 0)) : 0;
      // espectro: cada coluna sobe depressa e cai devagar; parado, uma onda baixa passeia
      for (let c = 0; c < eq.COL; c++) {
        const forma = 0.3 + 0.7 * Math.abs(Math.sin(t * 3.3 + c * 0.83) * Math.sin(t * 1.9 + c * 0.29)), graves = 1 - 0.45 * c / eq.COL;
        const quer = chamada ? Math.max(som * forma * graves * 1.25, 0.1 + 0.08 * Math.sin(t * 1.2 + c * 0.35)) : 0.06 + 0.1 * Math.max(0, Math.sin(t * 0.8 + c * 0.3));
        eq.nv[c] += (quer - eq.nv[c]) * Math.min(1, dt * (quer > eq.nv[c] ? 22 : 5));
        for (let l = 0; l < eq.LIN; l++) { const k = eq.nv[c] * eq.LIN > l + 0.35 ? eq.CORES[l] : eq.APAGA; eq.leds.setColorAt(c * eq.LIN + l, eq.cor.setRGB(k[0], k[1], k[2])); }
      }
      eq.leds.instanceColor.needsUpdate = true;
      // bastidor
      for (let c = 0; c < 2; c++) { const quer = Math.min(1, som * (c ? 0.92 : 1.05)); rack.a[c] += (quer - rack.a[c]) * Math.min(1, dt * (quer > rack.a[c] ? 16 : 4)); for (let i = 0; i < rack.N; i++) { const on = chamada && rack.a[c] * rack.N > i + 0.3; if (on) rack.cor.setRGB(i > 10 ? 1.8 : i > 8 ? 1.6 : 0.2, i > 10 ? 0.3 : i > 8 ? 1.25 : 1.5, i > 8 ? 0.2 : 0.55); else rack.cor.setRGB(0.03, 0.05, 0.045); rack.leds.setColorAt(c * rack.N + i, rack.cor); } }
      rack.leds.instanceColor.needsUpdate = true;
      const gira = musica && chamada ? 3.2 : 0; for (const f of rack.fitas) f.rotation.z -= gira * dt;
      rack.cone.position.z = 0.118 + rack.a[0] * 0.006 * Math.sin(t * 48); rack.cd.material.color.setScalar(chamada ? 1.2 : 0.35);
      rack.piloto.material.color.setRGB(0.3, chamada ? 1.6 : 0.3, 0.6); mic.led.material.color.setRGB(chamada ? 1.8 : 0.25, 0.2, 0.15);
      freq.mat.color.setScalar(chamada ? 1.25 : 0.5);
      muro.manchas[0].material.opacity = 0.8 + 0.2 * Math.sin(t * 0.21); muro.manchas[1].material.opacity = 0.8 + 0.2 * Math.sin(t * 0.17 + 2);
    },
  };
}
