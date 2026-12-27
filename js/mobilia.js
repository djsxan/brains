// Mobília do cenário principal: o balcão com o encosto, o posto de embarque (os botões de entrar) e a régua da chamada.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

const FONTE = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const suave = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });

let mats = null;
function materiais(env) {
  if (mats) return mats;
  return (mats = {
    ouro: new THREE.MeshStandardMaterial({ color: 0x8f6e38, metalness: 1, roughness: 0.52, envMap: env, envMapIntensity: 0.35 }),
    laca: new THREE.MeshStandardMaterial({ color: 0x2e2118, metalness: 0.1, roughness: 0.6, envMap: env, envMapIntensity: 0.3 }),
    palco: new THREE.MeshStandardMaterial({ color: 0x4c3a2a, metalness: 0, roughness: 0.92 }), saia: new THREE.MeshStandardMaterial({ color: 0x42200f, metalness: 0, roughness: 0.85 }),
  });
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
// Dentro da chamada, os meus botões (microfone, som, câmera, caretas, camarim e sair) são da mesma família do botão do programa:
// domo de laca com aro de latão e um anel de luz em volta. A luz diz o estado: âmbar baixinho em repouso, domo vermelho aceso
// quando está cortado, domo âmbar aceso quando está ligado. No painel eles ficam embutidos; fora dele, numa placa de esmalte.
const DESENHOS = {      // cheios, para lerem bem de longe; num quadro de 24 x 24. `fura` abre um vão no desenho
  mute(q) { q.beginPath(); q.roundRect(8.6, 2.6, 6.8, 11.6, 3.4); q.fill(); traco(q, 'M5 11.2a7 7 0 0 0 14 0M12 18.2v3M8.2 21.4h7.6', 2); },
  deaf(q) { traco(q, 'M4.4 15v-2.6a7.6 7.6 0 0 1 15.2 0V15', 2.2); q.beginPath(); q.roundRect(2.6, 13.2, 5.4, 7.8, 2.3); q.roundRect(16, 13.2, 5.4, 7.8, 2.3); q.fill(); },
  cam(q) { q.beginPath(); q.roundRect(2, 6.4, 13, 11.2, 2.6); q.fill(); const l = new Path2D('M17 11l4.4-3v8L17 13z'); q.fill(l); q.lineWidth = 1.4; q.stroke(l); },
  emo(q) { q.beginPath(); q.arc(12, 12, 9.6, 0, 7); q.fill(); fura(q, () => { q.beginPath(); q.ellipse(8.6, 9.4, 1.35, 1.8, 0, 0, 7); q.fill(); traco(q, 'M13.6 9.9q1.8-2 3.6 0', 1.6); q.fill(new Path2D('M6.4 13.4h11.2a5.6 5.6 0 0 1-11.2 0z')); }); },
  look(q) { q.fill(new Path2D('M12 2.4a9.6 9.6 0 1 0 0 19.2c1.7 0 2.5-1.2 2.3-2.5-.3-1.7-.5-3 1.6-3h2.5c2 0 3.2-1.500 3.200-4.100C21.600 6.600 17.300 2.400 12 2.400z')); fura(q, () => { for (const [x, y] of [[6.6, 12.4], [8.8, 7.8], [13.6, 6.4], [17.5, 9.6]]) { q.beginPath(); q.arc(x, y, 1.55, 0, 7); q.fill(); } }); } };
function traco(q, d, l) { q.lineWidth = l; q.lineCap = q.lineJoin = 'round'; q.stroke(new Path2D(d)); }
function fura(q, f) { q.globalCompositeOperation = 'destination-out'; f(); q.globalCompositeOperation = 'source-over'; }
// Perfil [[raio, z], …] de fora para dentro, varrido em volta de uma pílula com `c` de meio trecho reto (0 = redondo).
function volta(c, perfil, n = 28) {
  const P = [], U = [], I = [], m = 2 * (n + 1), r0 = perfil[0][0];
  for (const [r, z] of perfil) for (let i = 0; i < m; i++) { const lado = i <= n ? 1 : -1, a = -Math.PI / 2 + (i <= n ? i : i - 1) / n * Math.PI, x = Math.cos(a) * r + lado * c, y = Math.sin(a) * r; P.push(x, y, z); U.push(x / (2 * (c + r0)) + 0.5, y / (2 * r0) + 0.5); }
  for (let k = 0; k < perfil.length - 1; k++) for (let i = 0; i < m; i++) { const a = k * m + i, b = k * m + (i + 1) % m; I.push(a, b, a + m, b, b + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function regua(env) {
  const g = new THREE.Group(), corpo = new THREE.Group(), hastes = new THREE.Group(), teclas = {}; g.add(corpo, hastes); corpo.rotation.x = -0.1;
  const poe = (pai, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  const metal = (cor, r, e) => new THREE.MeshStandardMaterial({ color: cor, metalness: 1, roughness: r, envMap: env, envMapIntensity: e }), laca = (cor, r, e) => new THREE.MeshPhysicalMaterial({ color: cor, roughness: r, clearcoat: 1, clearcoatRoughness: 0.07, envMap: env, envMapIntensity: e });
  const latao = metal(0xb98f4c, 0.24, 0.85), latao2 = metal(0x7a5626, 0.4, 0.7), L = 1.2, A = 0.196, RETO = 0.076, casa = {};
  poe(corpo, volta(L / 2 - A / 2, [[0.09, -0.02], [0.09, 0.002], [0.086, 0.007], [0.076, 0.01], [0.04, 0.0115], [0, 0.012]]), laca(0x174652, 0.5, 0.6), 0, 0, 0);
  poe(corpo, volta(L / 2 - A / 2, [[0.098, -0.022], [0.098, 0.006], [0.0965, 0.011], [0.093, 0.0135], [0.089, 0.011], [0.0875, 0.004]]), latao, 0, 0, 0);
  const casca = corpo.children.slice();
  const cabo = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 10); for (const s of [-1, 1]) poe(hastes, cabo, latao2, s * (L / 2 - 0.12), 0, -0.02);
  const ABA = [[0.074, -0.014], [0.074, 0], [0.0725, 0.003], [0.0675, 0.004]], ARO = [[0.068, 0.002], [0.068, 0.008], [0.0665, 0.0135], [0.063, 0.0165], [0.0595, 0.0165], [0.0565, 0.0135], [0.055, 0.008], [0.055, -0.004]], LUZ = [[0.0555, 0.005], [0.0495, 0.005]];
  const DOMO = [[0.0512, -0.008], [0.0512, 0.011], [0.0502, 0.0155], [0.0478, 0.0188], [0.042, 0.0218], [0.032, 0.0242], [0.018, 0.0258], [0, 0.0264]];
  const formas = {}, forma = (c) => formas[c] || (formas[c] = [ABA, ARO, LUZ, DOMO].map((p) => volta(c, p)));
  const nova = (act, x, c) => {
    const cap = new THREE.Group(), botao = new THREE.Group(), [aba, aro, anel, domo] = forma(c); cap.position.set(x, 0, 0.022); cap.userData.act = botao.userData.act = act; corpo.add(cap); cap.add(botao);
    const tela = document.createElement('canvas'); tela.height = 256; tela.width = Math.round(256 * (c + 0.0512) / 0.0512); const t = new THREE.CanvasTexture(tela); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const mat = laca(0x120c09, 0.42, 0.7); mat.emissive.set(0xffffff); mat.emissiveMap = t; const luz = new THREE.MeshBasicMaterial({ color: 0 });
    poe(cap, aba, latao2, 0, 0, 0); poe(cap, aro, latao, 0, 0, 0); poe(cap, anel, luz, 0, 0, 0).castShadow = false; poe(botao, domo, mat, 0, 0, 0);
    const alvo = new THREE.Mesh(new THREE.BoxGeometry(2 * c + 0.15, A, 0.05), new THREE.MeshBasicMaterial({ visible: false })); alvo.position.z = 0.02; cap.add(alvo);      // área de toque, maior que a tecla
    teclas[act] = { cap, botao, mat, luz, c: tela, t, k: 0, press: 0, estado: null, cor: new THREE.Color(), quer: new THREE.Color(), anel: new THREE.Color(), querAnel: new THREE.Color() };
  };
  ['mute', 'deaf', 'cam', 'emo', 'look'].forEach((a, i) => nova(a, -L / 2 + 0.1 + i * 0.152, 0)); nova('power', L / 2 - 0.1 - RETO, RETO); for (const a in teclas) casa[a] = teclas[a].cap.position.x;
  const icone = document.createElement('canvas');
  function pinta(act) {
    const b = teclas[act], q = b.c.getContext('2d'), w = b.c.width, h = b.c.height, e = b.estado || {}, sair = act === 'power', fora = !!e.off || sair, on = !!e.on && !fora;
    // a luz de dentro do domo: mais forte no meio, morrendo na borda
    q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#000'; q.fillRect(0, 0, w, h);
    if (fora || on) { q.setTransform(w / h, 0, 0, 1, 0, 0); const v = q.createRadialGradient(h / 2, h * 0.56, 0, h / 2, h / 2, h * 0.52); for (const [p, cor] of fora ? [[0, '#a3160a'], [0.6, '#6d0c05'], [1, '#250301']] : [[0, '#ffc25e'], [0.55, '#d9811c'], [1, '#4f2205']]) v.addColorStop(p, cor); q.fillStyle = v; q.fillRect(0, 0, h, h); q.setTransform(1, 0, 0, 1, 0, 0); }
    icone.width = w; icone.height = h; const i = icone.getContext('2d'); i.fillStyle = i.strokeStyle = on ? '#1d0d03' : fora ? '#fff0d6' : '#ffcb82';
    if (sair) { i.textAlign = 'center'; i.textBaseline = 'middle'; if ('letterSpacing' in i) i.letterSpacing = '16px'; i.font = `400 150px ${FONTE}`; i.fillText('SAIR', w / 2 + 8, h / 2 + 9); }
    else { i.translate(w / 2, h / 2); i.scale(7.4, 7.4); i.translate(-12, -12); DESENHOS[act](i); if (e.risco) { fura(i, () => traco(i, 'M4 2.600l16.500 19', 5)); traco(i, 'M4 2.600l16.500 19', 2.1); } }
    if (!on) { q.shadowColor = fora ? 'rgba(255,120,80,.55)' : 'rgba(255,150,50,.6)'; q.shadowBlur = 16; } q.drawImage(icone, 0, 0); q.shadowBlur = 0; q.shadowColor = 'transparent';
    b.t.needsUpdate = true; b.quer.setHex(fora ? 0x7c0d06 : on ? 0xa85a12 : 0x120c09); b.querAnel.setHex(fora ? 0xff3a1c : 0xffa040).multiplyScalar(sair ? 0.35 : fora || on ? 1 : 0.22); if (!b.pronta) { b.cor.copy(b.quer); b.anel.copy(b.querAnel); b.pronta = true; }
  }
  const tudo = () => { for (const a in teclas) pinta(a); }; tudo(); if (document.fonts && document.fonts.load) document.fonts.load('400 100px "Brainshow Caps"').then(tudo).catch(() => {});
  let sobre = null, foco = null;
  return {
    g, corpo, teclas, L, A,
    // sem lista: placa inteira, com o corpo dela. Com lista { tecla: [x, y, z, giro] }: teclas soltas, embutidas no painel
    arruma(l) { for (const m of casca) m.visible = !l; corpo.rotation.x = l ? 0 : -0.1; for (const a in teclas) { const c = teclas[a].cap, p = l && l[a]; c.position.set(p ? p[0] : casa[a], p ? p[1] : 0, p ? p[2] : 0.022); c.rotation.y = p ? p[3] : 0; } },
    prende(comp) { hastes.visible = comp > 0; for (const m of hastes.children) { m.scale.y = Math.max(0.001, comp); m.position.y = A / 2 + comp / 2; } },
    estado(act, e) { const b = teclas[act]; if (!b || (b.estado && b.estado.off === e.off && b.estado.on === e.on && b.estado.risco === e.risco)) return; b.estado = e; pinta(act); },
    sobre(a) { sobre = a; }, foca(a) { foco = a; }, aperta(a) { if (teclas[a]) teclas[a].press = performance.now(); },
    // só o domo afunda; o aro fica
    anda(now, dt) { const s = Math.min(1, dt * 12); for (const a in teclas) { const b = teclas[a], u = (now - b.press) / 260, f = u >= 0 && u < 1 ? Math.sin(u * Math.PI) : 0, q = sobre === a || foco === a ? 1 : 0; b.k += (q - b.k) * s; b.cor.lerp(b.quer, s); b.anel.lerp(b.querAnel, s); b.mat.color.copy(b.cor); b.mat.emissiveIntensity = 0.9 + 0.45 * b.k; b.luz.color.copy(b.anel).multiplyScalar(1 + 1.6 * b.k); b.botao.position.z = -0.011 * f - (b.estado && b.estado.on ? 0.004 : 0); } },
  };
}

// ---------- balcão ----------
// Os potes ficam direto no balcão: tampo de madeira com filete de latão e frente canelada, com uma fita de luz escondida
// embaixo da borda. Atrás deles, um encosto baixo azul-petróleo separa os rostos da cidade.
function gomos(g, L, alto, mat, passo, fundo, y, z) { const n = Math.max(2, Math.round(L / passo)), im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, true, -Math.PI / 2, Math.PI), mat, n), m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, m4.makeScale(L / n, alto, fundo).setPosition((i - (n - 1) / 2) * L / n, y, z)); im.receiveShadow = true; im.frustumCulled = false; g.add(im); return im; }
export function balcao(larg, env, alto) {
  const M = materiais(env), g = new THREE.Group(), poe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  poe(new RoundedBoxGeometry(larg + 0.1, 0.034, 0.72, 3, 0.014), M.palco, 0, -0.017, -0.04); poe(new RoundedBoxGeometry(larg + 0.11, 0.01, 0.73, 2, 0.004), M.ouro, 0, -0.039, -0.04);
  if (alto) { fita(M); poe(new THREE.BoxGeometry(larg - 0.02, alto, 0.05), M.palco, 0, -0.044 - alto / 2, 0.2); gomos(g, larg - 0.04, alto, M.saia, 0.066, 0.034, -0.044 - alto / 2, 0.226); }
  return g;
}
export function encosto(larg, alto, env) {
  const M = materiais(env), g = new THREE.Group(), petroleo = M.petroleo || (M.petroleo = new THREE.MeshStandardMaterial({ color: 0x1d4b55, roughness: 0.6, metalness: 0.1, envMap: env, envMapIntensity: 0.25 }));
  for (const [w, h, z] of [[larg, alto * 0.86, -0.004], [larg * 0.72, alto, -0.012]]) { const b = new THREE.Mesh(new RoundedBoxGeometry(w + 0.03, h + 0.03, 0.03, 4, 0.014), M.ouro); b.position.set(0, h / 2, z - 0.02); b.castShadow = true; g.add(b); const f = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.03, 4, 0.014), petroleo); f.position.set(0, h / 2, z - 0.012); f.receiveShadow = true; g.add(f); }
  gomos(g, larg * 0.72 - 0.02, alto - 0.02, petroleo, 0.062, 0.03, alto / 2, 0); for (const s of [-1, 1]) { const w = larg * 0.14 - 0.012, x = s * (larg * 0.43 + 0.001), t = new THREE.Group(); t.position.x = x; g.add(t); gomos(t, w, alto * 0.86 - 0.02, petroleo, 0.062, 0.03, alto * 0.43, 0.006); }
  return g;
}
function fita(M) {
  if (!M.fita) {      // fita de luz escondida embaixo do degrau: lambe os gomos de cima para baixo
    const c = document.createElement('canvas'); c.width = 32; c.height = 256; const q = c.getContext('2d'), v = q.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, '#fff'); v.addColorStop(0.1, '#b9b9b9'); v.addColorStop(0.28, '#4c4c4c'); v.addColorStop(0.5, '#141414'); v.addColorStop(0.75, '#000'); q.fillStyle = v; q.fillRect(0, 0, 32, 256); const h = q.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,.75)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,.75)'); q.fillStyle = h; q.fillRect(0, 0, 32, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; M.saia.emissiveMap = t; M.saia.emissive.setRGB(0.4, 0.16, 0.06); M.saia.needsUpdate = true; M.fita = true;
  }
}
