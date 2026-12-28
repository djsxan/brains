// Mobília do cenário principal: o balcão, o posto de embarque (os botões de entrar) e a régua da chamada.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { gasta, madeira } from './materia.js?v=0.55.0';

const FONTE = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif';
const suave = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });

let mats = null;
function materiais(env) {
  if (mats) return mats;
  return (mats = {
    ouro: new THREE.MeshStandardMaterial({ color: 0xa67c3e, metalness: 1, roughness: 0.34, envMap: env, envMapIntensity: 0.75 }),
    laca: new THREE.MeshStandardMaterial({ color: 0x2e2118, metalness: 0.1, roughness: 0.6, envMap: env, envMapIntensity: 0.3 }),
palco: madeira(env, [1.3, 0.55], { cor: 0x8f7768, rug: 0.4, verniz: 0.3, espelho: true }), saia: madeira(env, [1.1, 0.09], { cor: 0x9a7462, rug: 0.5, verniz: 0.4, ripas: true }),
  });
}


// ---------- posto de embarque ----------
// Fora da chamada, uma placa de esmalte pendurada na estante, sob o pote da pessoa: em cima, o visor de laca com o nome em
// letra acesa; embaixo, a seta, ENTRAR (domo âmbar aceso), a outra seta e o camarim. Mesma família das teclas do painel.
export function embarque(env) {
  const g = new THREE.Group(), console_ = new THREE.Group(), face = new THREE.Group(), teclas = {}; g.add(console_); console_.add(face);
  const latao = novoMetal(env, 0xb98f4c, 0.24, 0.85), latao2 = novoMetal(env, 0x7a5626, 0.4, 0.7), CX = 0.352, CY = 0.1, R = 0.05, Y = -0.212; face.position.set(0, Y, 0); face.rotation.x = -0.12;
  // presa por trás nas colunas da estante
  for (const s of [-1, 1]) for (const y of [-0.075, 0.075]) poe(face, new THREE.CylinderGeometry(0.011, 0.011, 0.05, 16), latao2, s * (CX + 0.03), y, -0.04).rotation.x = Math.PI / 2;
  // esmalte com um sol gravado, nascendo do ENTRAR
  const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 384; const q0 = sc.getContext('2d'); q0.fillStyle = '#1b5260'; q0.fillRect(0, 0, 1024, 384); q0.translate(430, 330); for (let i = 0; i < 40; i++) { q0.fillStyle = i % 2 ? 'rgba(120,205,205,.10)' : 'rgba(0,14,20,.26)'; q0.beginPath(); q0.moveTo(0, 0); q0.arc(0, 0, 1100, i / 40 * Math.PI * 2, (i + 1) / 40 * Math.PI * 2); q0.fill(); } q0.setTransform(1, 0, 0, 1, 0, 0); const v0 = q0.createRadialGradient(512, 190, 120, 512, 190, 620); v0.addColorStop(0, 'rgba(0,10,14,0)'); v0.addColorStop(1, 'rgba(0,8,12,.72)'); q0.fillStyle = v0; q0.fillRect(0, 0, 1024, 384);
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 8; const esmalte = novaLaca(env, 0xffffff, 0.5, 0.6); esmalte.map = st;
  poe(face, volta(CX, [[R, -0.024], [R, 0.002], [0.046, 0.007], [0.036, 0.0095], [0, 0.0105]], 28, CY), esmalte, 0, 0, 0);
  poe(face, volta(CX, [[0.058, -0.026], [0.058, 0.007], [0.0565, 0.012], [0.053, 0.0145], [0.049, 0.012], [0.0475, 0.004]], 28, CY), latao, 0, 0, 0);
  poe(face, volta(CX, [[0.0315, 0.0085], [0.031, 0.0125], [0.0295, 0.0125], [0.029, 0.0085]], 28, CY), latao2, 0, 0, 0);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const p = poe(face, new THREE.SphereGeometry(0.0062, 14, 10), latao, x * (CX + 0.012), y * (CY + 0.012), 0.0095); p.scale.z = 0.6; }
  // o visor do nome: moldura de latão e laca preta funda, com a letra acesa por trás
  const NX = 0.292, NR = 0.05, yN = 0.062, nome = new THREE.Group(); nome.position.set(0, yN, 0.012); nome.userData.act = 'nome'; face.add(nome);
  poe(nome, volta(NX, [[0.06, -0.006], [0.06, 0.004], [0.058, 0.0095], [0.0545, 0.0115], [0.051, 0.0095], [0.0495, 0.003], [0.0495, -0.003]]), latao, 0, 0, 0);
  const nc = document.createElement('canvas'); nc.width = 1536; nc.height = Math.round(1536 * NR / (NX + NR)); const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace; nt.anisotropy = 8; const vidro = novaLaca(env, 0x0b0705, 0.4, 0.75); vidro.emissive.set(0xffffff); vidro.emissiveMap = nt;
  const visor = poe(nome, volta(NX, [[NR, -0.001], [0.044, 0.0015], [0.024, 0.0032], [0, 0.0036]]), vidro, 0, 0, 0);
  const alvo = new THREE.Mesh(new THREE.BoxGeometry(2 * (NX + 0.06), 0.12, 0.03), new THREE.MeshBasicMaterial({ visible: false })); nome.add(alvo);
  const yB = -0.068, seta = (d) => (i) => traco(i, d, 3.4);
  teclas.ant = tecla(face, env, 'ant', -0.318, yB, 0, 0.15); teclas.power = tecla(face, env, 'power', -0.076, yB, 0.098, 0.15); teclas.prox = tecla(face, env, 'prox', 0.166, yB, 0, 0.15); teclas.look = tecla(face, env, 'look', 0.318, yB, 0, 0.15); for (const a in teclas) teclas[a].cap.position.z = 0.012;
  const estado = { nome: '', foco: false, caret: 0, erro: 0 }; let ultimo = '', kN = 0, sobre = null, foco = null, antes = 0;
  function escreve(cursor) {
    const erro = performance.now() < estado.erro, chave = [estado.nome, estado.foco && cursor, estado.caret, erro].join('|'); if (chave === ultimo) return; ultimo = chave; const vazio = !estado.nome && !estado.foco, q = nc.getContext('2d'), w = nc.width, h = nc.height, txt = (vazio ? 'seu nome' : estado.nome).toUpperCase(), cor = erro ? '#ff5a38' : vazio ? '#7a5427' : '#ffcb82'; let px = Math.round(h * 0.72);
    q.fillStyle = '#000'; q.fillRect(0, 0, w, h); if (!vazio) { q.save(); q.scale(w / h, 1); const v = q.createRadialGradient(h / 2, h * 0.55, 0, h / 2, h / 2, h * 0.5); v.addColorStop(0, erro ? '#3a0a04' : '#2c1505'); v.addColorStop(1, '#000'); q.fillStyle = v; q.fillRect(0, 0, h, h); q.restore(); }
    q.textBaseline = 'middle'; q.textAlign = 'left'; if ('letterSpacing' in q) q.letterSpacing = '12px'; do { q.font = `400 ${px}px ${FONTE}`; px -= 6; } while (q.measureText(txt).width > w - 170 && px > 50);
    const larg = q.measureText(txt).width - 12, x0 = (w - larg) / 2; q.fillStyle = cor; q.shadowColor = erro ? 'rgba(255,70,30,.7)' : 'rgba(255,140,40,.65)'; q.shadowBlur = vazio ? 0 : 22; q.fillText(txt, x0, h * 0.54); if (estado.foco && cursor) q.fillRect(x0 + q.measureText(txt.slice(0, estado.caret)).width, h * 0.2, 9, h * 0.62); q.shadowBlur = 0; nt.needsUpdate = true;
  }
  const pintaTudo = () => { pintaTecla(teclas.ant, '', { desenho: seta('M14.8 5.6L8.4 12l6.4 6.4') }); pintaTecla(teclas.prox, '', { desenho: seta('M9.2 5.600L15.6 12l-6.4 6.4') }); pintaTecla(teclas.look, '', { desenho: DESENHOS.look }); pintaTecla(teclas.power, 'on', { texto: 'ENTRAR' }); ultimo = ''; escreve(false); };
  pintaTudo(); if (document.fonts && document.fonts.load) document.fonts.load('400 100px "Brainshow Caps"').then(pintaTudo).catch(() => {});
  return {
    g, console: console_, placa: visor, meia: [NX + NR * 0.6, NR * 0.9], estado,
    sobre(act) { sobre = act; }, foca(act) { foco = act; }, aperta(act) { if (teclas[act]) teclas[act].press = performance.now(); },
    anda(now, t) {
      const s = Math.min(1, Math.max(0.03, (now - antes) / 1000) * 10); antes = now; escreve(Math.floor(now / 500) % 2 === 0); const pronto = !!estado.nome.trim();
      for (const a in teclas) andaTecla(teclas[a], now, s, sobre === a || foco === a, false, a === 'power' ? (pronto ? 1.04 + 0.06 * Math.sin(t * 2.2) : 0.42) : 1);
      kN += ((sobre === 'nome' || estado.foco ? 1 : 0) - kN) * s; vidro.emissiveIntensity = 0.95 + 0.35 * kN;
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
  look(q) { q.fill(new Path2D('M12 2.4a9.6 9.6 0 1 0 0 19.2c1.7 0 2.5-1.2 2.3-2.5-.3-1.7-.5-3 1.6-3h2.5c2 0 3.2-1.5 3.2-4.100C21.6 6.6 17.3 2.4 12 2.400z')); fura(q, () => { for (const [x, y] of [[6.6, 12.4], [8.8, 7.8], [13.6, 6.4], [17.5, 9.6]]) { q.beginPath(); q.arc(x, y, 1.55, 0, 7); q.fill(); } }); },
  screen(q) { q.beginPath(); q.roundRect(2.2, 3.8, 19.6, 12.8, 2.4); q.fill(); fura(q, () => traco(q, 'M12 13.6V7.6M8.9 10.2L12 7.1l3.1 3.1', 2)); traco(q, 'M8 20.2h8', 2.3); },
  appaudio(q) { const f = new Path2D('M3 9.4h4l5.4-4.4v14L7 14.6H3z'); q.fill(f); q.lineWidth = 1.4; q.lineJoin = 'round'; q.stroke(f); traco(q, 'M15.8 9a4.6 4.6 0 0 1 0 6M18.6 6.2a8.6 8.6 0 0 1 0 11.6', 2.1); },
  full(q) { traco(q, 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', 2.8); },
  gear(q) { q.save(); q.translate(12, 12); for (let i = 0; i < 8; i++) { q.rotate(Math.PI / 4); q.beginPath(); q.roundRect(-2, -10.2, 4, 6, 1.2); q.fill(); } q.beginPath(); q.arc(0, 0, 7.1, 0, 7); q.fill(); q.restore(); fura(q, () => { q.beginPath(); q.arc(12, 12, 3.1, 0, 7); q.fill(); }); } };
function traco(q, d, l) { q.lineWidth = l; q.lineCap = q.lineJoin = 'round'; q.stroke(new Path2D(d)); }
function fura(q, f) { q.globalCompositeOperation = 'destination-out'; f(); q.globalCompositeOperation = 'source-over'; }
// Perfil [[raio, z], …] de fora para dentro, varrido em volta de uma pílula com `c` de meio trecho reto (0 = redondo) ou, com
// `d`, de um retângulo de cantos redondos.
function volta(c, perfil, n = 28, d = 0) {
  const P = [], U = [], I = [], C = [], r0 = perfil[0][0], cantos = d ? [[1, -1, -0.5], [1, 1, 0], [-1, 1, 0.5], [-1, -1, 1]] : [[1, 0, -0.5], [-1, 0, 0.5]], passo = d ? n / 2 : n, giro = d ? 0.5 : 1;
  for (const [sx, sy, a0] of cantos) for (let i = 0; i <= passo; i++) { const a = (a0 + i / passo * giro) * Math.PI; C.push([sx * c, sy * d, Math.cos(a), Math.sin(a)]); }
  const m = C.length; for (const [r, z] of perfil) for (const [cx, cy, x, y] of C) { const X = cx + x * r, Y = cy + y * r; P.push(X, Y, z); U.push(X / (2 * (c + r0)) + 0.5, Y / (2 * (d + r0)) + 0.5); }
  for (let k = 0; k < perfil.length - 1; k++) for (let i = 0; i < m; i++) { const a = k * m + i, b = k * m + (i + 1) % m; I.push(a, b, a + m, b, b + m, a + m); }
  if (d && perfil[perfil.length - 1][0] < 1e-6) { const b = (perfil.length - 1) * m, q = passo + 1; I.push(b, b + q, b + 2 * q, b, b + 2 * q, b + 3 * q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const ABA = [[0.074, -0.014], [0.074, 0], [0.0725, 0.003], [0.0675, 0.004]], ARO = [[0.068, 0.002], [0.068, 0.008], [0.0665, 0.0135], [0.063, 0.0165], [0.0595, 0.0165], [0.0565, 0.0135], [0.055, 0.008], [0.055, -0.004]], LUZ = [[0.0555, 0.005], [0.0495, 0.005]];
const DOMO = [[0.0512, -0.008], [0.0512, 0.011], [0.0502, 0.0155], [0.0478, 0.0188], [0.042, 0.0218], [0.032, 0.0242], [0.018, 0.0258], [0, 0.0264]];
const poe = (pai, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
const novoMetal = (env, cor, r, e) => gasta(new THREE.MeshStandardMaterial({ color: cor, metalness: 1, roughness: r, envMap: env, envMapIntensity: e })), novaLaca = (env, cor, r, e) => gasta(new THREE.MeshPhysicalMaterial({ color: cor, roughness: r, clearcoat: 1, clearcoatRoughness: 0.07, envMap: env, envMapIntensity: e }), 0.7);
// Uma tecla da família: aba, aro de latão, anel de luz e o domo que afunda. O desenho aceso é o mapa de luz do domo.
const formas = {};
function tecla(pai, env, act, x, y, c, altura) {
  const f = formas[c] || (formas[c] = [ABA, ARO, LUZ, DOMO].map((p) => volta(c, p))), cap = new THREE.Group(), botao = new THREE.Group(); cap.position.set(x, y, 0.022); cap.userData.act = botao.userData.act = act; pai.add(cap); cap.add(botao);
  const tela = document.createElement('canvas'); tela.height = 256; tela.width = Math.round(256 * (c + 0.0512) / 0.0512); const t = new THREE.CanvasTexture(tela); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mat = novaLaca(env, 0x120c09, 0.42, 0.7); mat.emissive.set(0xffffff); mat.emissiveMap = t; const luz = new THREE.MeshBasicMaterial({ color: 0 });
  poe(cap, f[0], env.latao2 || (env.latao2 = novoMetal(env, 0x7a5626, 0.4, 0.7)), 0, 0, 0); poe(cap, f[1], env.latao || (env.latao = novoMetal(env, 0xb98f4c, 0.24, 0.85)), 0, 0, 0); poe(cap, f[2], luz, 0, 0, 0).castShadow = false; poe(botao, f[3], mat, 0, 0, 0);
  const alvo = new THREE.Mesh(new THREE.BoxGeometry(2 * c + 0.15, altura, 0.05), new THREE.MeshBasicMaterial({ visible: false })); alvo.position.z = 0.02; cap.add(alvo);      // área de toque, maior que a tecla
  return { cap, botao, mat, luz, c: tela, t, k: 0, press: 0, estado: null, cor: new THREE.Color(), quer: new THREE.Color(), anel: new THREE.Color(), querAnel: new THREE.Color() };
}
const icone = document.createElement('canvas');
// texto: palavra no lugar do desenho; tom: 'fora' (vermelho aceso), 'on' (âmbar aceso) ou '' (laca com desenho aceso)
function pintaTecla(b, tom, { texto = '', desenho = null, risco = false, px = 150, anel = 1 } = {}) {
  const q = b.c.getContext('2d'), w = b.c.width, h = b.c.height, fora = tom === 'fora', on = tom === 'on';
  // a luz de dentro do domo: mais forte no meio, morrendo na borda
  q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#000'; q.fillRect(0, 0, w, h);
  if (fora || on) { q.setTransform(w / h, 0, 0, 1, 0, 0); const v = q.createRadialGradient(h / 2, h * 0.56, 0, h / 2, h / 2, h * 0.52); for (const [p, cor] of fora ? [[0, '#a3160a'], [0.6, '#6d0c05'], [1, '#250301']] : [[0, '#ffc25e'], [0.55, '#d9811c'], [1, '#4f2205']]) v.addColorStop(p, cor); q.fillStyle = v; q.fillRect(0, 0, h, h); q.setTransform(1, 0, 0, 1, 0, 0); }
  icone.width = w; icone.height = h; const i = icone.getContext('2d'); i.fillStyle = i.strokeStyle = on ? '#1d0d03' : fora ? '#fff0d6' : '#ffcb82';
  if (texto) { i.textAlign = 'center'; i.textBaseline = 'middle'; if ('letterSpacing' in i) i.letterSpacing = '16px'; i.font = `400 ${px}px ${FONTE}`; i.fillText(texto, w / 2 + 8, h / 2 + 9); }
  else { i.translate(w / 2, h / 2); i.scale(7.4, 7.4); i.translate(-12, -12); desenho(i); if (risco) { fura(i, () => traco(i, 'M4 2.6l16.5 19', 5)); traco(i, 'M4 2.6l16.5 19', 2.1); } }
  if (!on) { q.shadowColor = fora ? 'rgba(255,120,80,.55)' : 'rgba(255,150,50,.6)'; q.shadowBlur = 16; } q.drawImage(icone, 0, 0); q.shadowBlur = 0; q.shadowColor = 'transparent';
  b.t.needsUpdate = true; b.quer.setHex(fora ? 0x7c0d06 : on ? 0xa85a12 : 0x120c09); b.querAnel.setHex(fora ? 0xff3a1c : 0xffa040).multiplyScalar(anel * (fora || on ? 1 : 0.22)); if (!b.pronta) { b.cor.copy(b.quer); b.anel.copy(b.querAnel); b.pronta = true; }
}
// só o domo afunda; o aro fica
function andaTecla(b, now, s, aceso, preso, brilho = 1) { const u = (now - b.press) / 260, f = u >= 0 && u < 1 ? Math.sin(u * Math.PI) : 0; b.k += ((aceso ? 1 : 0) - b.k) * s; b.cor.lerp(b.quer, s); b.anel.lerp(b.querAnel, s); b.mat.color.copy(b.cor).multiplyScalar(0.4 + 0.6 * brilho); b.mat.emissiveIntensity = (0.9 + 0.45 * b.k) * brilho; b.luz.color.copy(b.anel).multiplyScalar((1 + 1.6 * b.k) * brilho); b.botao.position.z = -0.011 * f - (preso ? 0.004 : 0); }
// Três jeitos de arrumar: 'linha' (embaixo da TV), 'dupla' (duas fileiras, no celular) e embutida no painel.
export const TECLAS = ['mute', 'deaf', 'cam', 'screen', 'appaudio', 'emo', 'look', 'full', 'gear', 'power'];
export function regua(env) {
  const g = new THREE.Group(), corpo = new THREE.Group(), hastes = new THREE.Group(), teclas = {}; g.add(corpo, hastes); corpo.rotation.x = -0.1;
  const latao = novoMetal(env, 0xb98f4c, 0.24, 0.85), latao2 = novoMetal(env, 0x7a5626, 0.4, 0.7), esmalte = novaLaca(env, 0x174652, 0.5, 0.6), RETO = 0.076, MED = { linha: { L: 1.768, A: 0.196 }, dupla: { L: 0.978, A: 0.36 } }, casas = { linha: {}, dupla: {} }, cascas = {};
  for (const k in MED) { const { L, A } = MED[k], d = k === 'dupla' ? A / 2 - 0.098 : 0, q = cascas[k] = new THREE.Group(); corpo.add(q); poe(q, volta(L / 2 - 0.098, [[0.09, -0.02], [0.09, 0.002], [0.086, 0.007], [0.076, 0.01], [0.04, 0.0115], [0, 0.012]], 28, d), esmalte, 0, 0, 0); poe(q, volta(L / 2 - 0.098, [[0.098, -0.022], [0.098, 0.006], [0.0965, 0.011], [0.093, 0.0135], [0.089, 0.011], [0.0875, 0.004]], 28, d), latao, 0, 0, 0); }
  const cabo = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 10); for (const s of [-1, 1]) poe(hastes, cabo, latao2, s * 0.37, 0, -0.02);
  TECLAS.forEach((a, i) => {
    const l = MED.linha.L / 2, d = MED.dupla.L / 2; casas.linha[a] = a === 'power' ? [l - 0.176, 0] : [-l + 0.1 + i * 0.152 + (i > 4 ? 0.03 : 0), 0]; casas.dupla[a] = a === 'power' ? [d - 0.176, -0.082] : i < 5 ? [-d + 0.1 + i * (2 * d - 0.2) / 4, 0.082] : [-d + 0.1 + (i - 5) * 0.152, -0.082];
    teclas[a] = tecla(corpo, env, a, 0, 0, a === 'power' ? RETO : 0, 0.16);
  });
  function pinta(act) { const b = teclas[act], e = b.estado || {}, sair = act === 'power'; pintaTecla(b, e.off || sair ? 'fora' : e.on ? 'on' : '', { texto: sair ? 'SAIR' : '', desenho: DESENHOS[act], risco: e.risco, anel: sair ? 0.35 : 1 }); }
  const tudo = () => { for (const a in teclas) pinta(a); }; tudo(); if (document.fonts && document.fonts.load) document.fonts.load('400 100px "Brainshow Caps"').then(tudo).catch(() => {});
  let sobre = null, foco = null, modo = 'linha';
  const api = {
    g, corpo, teclas, medida: (k) => MED[k],
    // nome de uma placa ('linha' ou 'dupla'), com o corpo dela; ou uma lista { tecla: [x, y, z, giro] }: teclas soltas, embutidas no painel
    arruma(l) { modo = typeof l === 'string' ? l : modo; const solta = typeof l !== 'string'; for (const k in cascas) cascas[k].visible = !solta && k === modo; corpo.rotation.x = solta ? 0 : -0.1; for (const a in teclas) { const c = teclas[a].cap, p = solta && l[a], h = casas[modo][a]; c.position.set(p ? p[0] : h[0], p ? p[1] : h[1], p ? p[2] : 0.022); c.rotation.y = p ? p[3] : 0; } },
    prende(comp) { hastes.visible = comp > 0; for (const m of hastes.children) { m.scale.y = Math.max(0.001, comp); m.position.y = MED[modo].A / 2 + comp / 2; } },
    estado(act, e) { const b = teclas[act]; if (!b || (b.estado && b.estado.off === e.off && b.estado.on === e.on && b.estado.risco === e.risco)) return; b.estado = e; pinta(act); },
    sobre(a) { sobre = a; }, foca(a) { foco = a; }, aperta(a) { if (teclas[a]) teclas[a].press = performance.now(); },
    anda(now, dt) { const s = Math.min(1, dt * 12); for (const a in teclas) andaTecla(teclas[a], now, s, sobre === a || foco === a, teclas[a].estado && teclas[a].estado.on); },
  };
  api.arruma('linha'); return api;
}

// ---------- o lugar do anfitrião ----------
// Um púlpito de laca em degraus, com um anel de luz, e atrás do pote um resplendor de latão, o mesmo sol do mostrador do
// programa. Os raios acendem com a voz de quem está nele.
export const PULPITO = 0.075;
export function pulpito(env) {
  const g = new THREE.Group(), latao = novoMetal(env, 0xb98f4c, 0.24, 0.85), laca = novaLaca(env, 0x140d09, 0.4, 0.65), raio = novoMetal(env, 0xb98f4c, 0.26, 0.85), H = PULPITO; raio.emissive.setHex(0xff9a2e); raio.emissiveIntensity = 0;
  const gira = (pts, mat, y = 0) => poe(g, new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 84), mat, 0, y, 0);
  gira([[0.2, 0], [0.262, 0], [0.262, 0.026], [0.257, 0.031], [0.2, 0.031]], laca); gira([[0.262, 0.0265], [0.2665, 0.029], [0.2665, 0.033], [0.262, 0.036], [0.24, 0.036]], latao); gira([[0.24, 0.036], [0.24, 0.0425], [0.236, 0.0425]], new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.86, 0.32), toneMapped: false })).castShadow = false;
  gira([[0.246, 0.0425], [0.246, H - 0.009], [0.242, H - 0.006]], laca); gira([[0.242, H - 0.008], [0.2485, H - 0.007], [0.2485, H - 0.002], [0.244, H], [0, H]], latao);
  // resplendor
  const cy = H + 0.375, R = 0.272, fundo = new THREE.Group(); fundo.position.set(0, cy, -0.17); g.add(fundo); const A0 = 0.02, arco = (r, t) => poe(fundo, new THREE.TorusGeometry(r, t, 10, 90, Math.PI - 2 * A0), latao, 0, 0, 0); arco(R, 0.0068).rotation.z = A0; arco(R + 0.0165, 0.0028).rotation.z = A0;
  for (const s of [-1, 1]) { poe(fundo, new THREE.CylinderGeometry(0.0068, 0.0068, cy - H * 0.5, 14), latao, s * R, -(cy - H * 0.5) / 2, 0); poe(fundo, new THREE.SphereGeometry(0.0125, 18, 12), latao, s * R, 0, 0); }
  for (let i = 0; i < 15; i++) { const a = Math.PI * (0.09 + 0.82 * i / 14), l = i % 2 ? 0.042 : 0.07, r1 = R + 0.022, s = new THREE.Shape(); s.moveTo(-0.0085, 0); s.lineTo(0.0085, 0); s.lineTo(0.0125, l * 0.86); s.lineTo(0, l); s.lineTo(-0.0125, l * 0.86); s.closePath(); const m = poe(fundo, new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2 }), raio, Math.cos(a) * r1, Math.sin(a) * r1, -0.004); m.rotation.z = a - Math.PI / 2; }
  // plaquinha
  const c = document.createElement('canvas'); c.width = 640; c.height = 112; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const pinta = () => { const q = c.getContext('2d'); q.clearRect(0, 0, 640, 112); q.fillStyle = '#150d09'; q.beginPath(); q.roundRect(3, 3, 634, 106, 14); q.fill(); q.fillStyle = '#ffcb82'; q.textAlign = 'center'; q.textBaseline = 'middle'; if ('letterSpacing' in q) q.letterSpacing = '16px'; q.font = `400 84px ${FONTE}`; q.fillText('ANFITRIÃO', 328, 62); t.needsUpdate = true; }; pinta(); if (document.fonts && document.fonts.load) document.fonts.load('400 100px "Brainshow Caps"').then(pinta).catch(() => {});
  const pl = poe(g, new RoundedBoxGeometry(0.212, 0.04, 0.012, 3, 0.005), latao, 0, 0.021, 0.263); pl.rotation.x = -0.05; poe(pl, new THREE.PlaneGeometry(0.205, 0.0355), new THREE.MeshBasicMaterial({ map: t, transparent: true }), 0, 0, 0.0066).castShadow = false;
  let k = 0; return { g, anda(dt, voz) { k += (Math.min(1, voz * 1.4) - k) * Math.min(1, dt * (voz > k ? 14 : 4)); raio.emissiveIntensity = 0.05 + 0.9 * k; } };
}

// ---------- o armário da estante ----------
// Fecha o móvel de quem está fora: nogueira com duas portas, friso e puxadores de latão, do nível do balcão até o chão.
export function armario(larg, alto, env) {
  const M = materiais(env), g = new THREE.Group(), latao = novoMetal(env, 0xb98f4c, 0.26, 0.8), laca = novaLaca(env, 0x140d09, 0.42, 0.55), D = 0.32;
  poe(g, new RoundedBoxGeometry(larg, alto, D, 2, 0.006), laca, 0, -alto / 2, 0); poe(g, new RoundedBoxGeometry(larg + 0.03, 0.02, D + 0.03, 3, 0.007), M.palco, 0, -0.004, 0); poe(g, new RoundedBoxGeometry(larg + 0.036, 0.007, D + 0.036, 2, 0.003), latao, 0, -0.0175, 0);
  const n = larg > 0.5 ? 2 : 1, w = (larg - 0.03) / n, hp = Math.min(alto - 0.1, 0.78); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w; poe(g, new RoundedBoxGeometry(w - 0.016, hp, 0.016, 3, 0.006), M.saia, x, -0.04 - hp / 2, D / 2 + 0.004); for (const s of [-1, 1]) { poe(g, new RoundedBoxGeometry(0.0045, hp - 0.05, 0.004, 1, 0.001), latao, x + s * (w / 2 - 0.034), -0.04 - hp / 2, D / 2 + 0.0135); poe(g, new RoundedBoxGeometry(w - 0.064, 0.0045, 0.004, 1, 0.001), latao, x, -0.04 - hp / 2 + s * (hp / 2 - 0.026), D / 2 + 0.0135); } const lado = n === 1 ? 1 : i ? -1 : 1; poe(g, new THREE.SphereGeometry(0.0115, 20, 14), latao, x + lado * (w / 2 - 0.055), -0.2, D / 2 + 0.024); }
  return g;
}

// ---------- balcão ----------
// Os potes ficam direto no balcão: tampo de madeira com filete de latão e frente canelada, com uma fita de luz escondida
// embaixo da borda.
function gomos(g, L, alto, mat, passo, fundo, y, z) { const n = Math.max(2, Math.round(L / passo)), im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, true, -Math.PI / 2, Math.PI), mat, n), m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, m4.makeScale(L / n, alto, fundo).setPosition((i - (n - 1) / 2) * L / n, y, z)); im.receiveShadow = true; im.frustumCulled = false; g.add(im); return im; }
export function balcao(larg, env, alto) {
  const M = materiais(env), g = new THREE.Group(), poe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  poe(new RoundedBoxGeometry(larg + 0.1, 0.034, 0.72, 3, 0.014), M.palco, 0, -0.017, -0.04); poe(new RoundedBoxGeometry(larg + 0.11, 0.01, 0.73, 2, 0.004), M.ouro, 0, -0.039, -0.04);
  if (alto) { fita(M); poe(new THREE.BoxGeometry(larg - 0.02, alto, 0.05), M.palco, 0, -0.044 - alto / 2, 0.2); gomos(g, larg - 0.04, alto, M.saia, 0.066, 0.034, -0.044 - alto / 2, 0.226); }
  return g;
}
export function acende(k) { if (mats) mats.saia.emissiveIntensity = k; }
function fita(M) {
  if (!M.fita) {      // fita de luz escondida embaixo do degrau: lambe os gomos de cima para baixo
    const c = document.createElement('canvas'); c.width = 32; c.height = 256; const q = c.getContext('2d'), v = q.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, '#fff'); v.addColorStop(0.1, '#b9b9b9'); v.addColorStop(0.28, '#4c4c4c'); v.addColorStop(0.5, '#141414'); v.addColorStop(0.75, '#000'); q.fillStyle = v; q.fillRect(0, 0, 32, 256); const h = q.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,.75)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,.75)'); q.fillStyle = h; q.fillRect(0, 0, 32, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; M.saia.emissiveMap = t; M.saia.emissive.setRGB(0.4, 0.16, 0.06); M.saia.needsUpdate = true; M.fita = true;
  }
}
