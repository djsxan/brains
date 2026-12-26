// Estúdio de rádio antigo: a sala onde o móvel dos potes fica. Parede de placas acústicas sobre lambri de nogueira,
// cortinas de veludo nas pontas, letreiro NO AR, discos de ouro, microfone de fita no pedestal e um bastidor de
// equipamento com válvulas, rolos de fita e medidores. Tudo geometria simples e texturas desenhadas aqui mesmo.
// A vida vem de pouca coisa: os ponteiros e as válvulas seguem a voz da sala, os rolos giram com a música,
// o NO AR acende com o programa e o ponteiro do dial passeia devagar.
import * as THREE from '../vendor/three.module.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';

function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

const std = (o) => new THREE.MeshStandardMaterial(o);
const luz = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
const FONTE = '"Bebas Neue", Impact, "Arial Narrow", sans-serif';

function placaAcustica() {
  const t = canvasTex(256, 256), g = t.image.getContext('2d');
  g.fillStyle = '#6d6955'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,225' : '30,26,14'},${0.015 + Math.random() * 0.04})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 1 + Math.random() * 2); }
  g.fillStyle = 'rgba(38,34,24,.55)'; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.beginPath(); g.arc(16 + x * 14.9, 16 + y * 14.9, 1.7, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(20,18,10,.8)'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256); g.strokeStyle = 'rgba(255,248,220,.12)'; g.lineWidth = 2; g.strokeRect(4, 4, 248, 248);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Pano de alto-falante: o fundo do móvel, atrás dos potes.
export function pano() {
  const t = canvasTex(64, 64), g = t.image.getContext('2d'); g.fillStyle = '#9a8454'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 4) { g.fillStyle = 'rgba(35,26,12,.42)'; g.fillRect(i, 0, 1.5, 64); g.fillRect(0, i, 64, 1.5); g.fillStyle = 'rgba(255,236,190,.1)'; g.fillRect(i + 2, 0, 1, 64); }
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function parede(wood) {
  const g = new THREE.Group(), Z = -0.95;                                   // a origem do grupo fica na altura do friso
  const tt = placaAcustica(); tt.repeat.set(14 / 0.55, 5 / 0.55);
  const cima = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), std({ map: tt, roughness: 0.96, color: 0x8a8780 })); cima.position.set(0, 2.5, Z); cima.receiveShadow = true; g.add(cima);
  const wm = wood.clone(); wm.map = wood.map.clone(); wm.map.rotation = Math.PI / 2; wm.map.repeat.set(6, 9); wm.map.needsUpdate = true; wm.color = new THREE.Color(0x8d7f74);
  const baixo = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), wm); baixo.position.set(0, -3, Z + 0.01); baixo.receiveShadow = true; g.add(baixo);
  // ripas do lambri e almofadas entre elas
  const ripa = new THREE.InstancedMesh(new RoundedBoxGeometry(0.05, 6, 0.03, 1, 0.006), wm, 30), m4 = new THREE.Matrix4();
  for (let i = 0; i < 30; i++) { m4.makeTranslation((i - 14.5) * 0.47, -3, Z + 0.025); ripa.setMatrixAt(i, m4); } ripa.receiveShadow = true; g.add(ripa);
  const friso = new THREE.Mesh(new RoundedBoxGeometry(14, 0.07, 0.07, 1, 0.012), wm); friso.position.set(0, 0, Z + 0.04); friso.castShadow = friso.receiveShadow = true; g.add(friso);
  const filete = new THREE.Mesh(new THREE.BoxGeometry(14, 0.008, 0.008), std({ color: 0xb8924e, metalness: 1, roughness: 0.32 })); filete.position.set(0, -0.05, Z + 0.062); g.add(filete);
  // a luz da sala fica no meio: as pontas e o alto da parede caem na penumbra
  const st = canvasTex(256, 256), sc = st.image.getContext('2d'), gr = sc.createRadialGradient(128, 150, 20, 128, 150, 190); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.8)'); sc.fillStyle = gr; sc.fillRect(0, 0, 256, 256);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false })); sombra.position.set(0, 0.6, Z + 0.08); sombra.renderOrder = -2; g.add(sombra);
  return g;
}

function cortina(lado) {
  const geo = new THREE.PlaneGeometry(1.5, 6, 72, 1), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, 0.05 * Math.sin(x * 31) + 0.025 * Math.sin(x * 11.3 + 1) + 0.012 * Math.sin(x * 67)); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std({ color: 0x64121f, roughness: 0.82, metalness: 0, side: THREE.DoubleSide })); m.receiveShadow = true; m.userData.lado = lado; return m;
}

function letreiro() {
  const g = new THREE.Group(), caixa = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.19, 0.07, 3, 0.02), std({ color: 0x15191a, metalness: 0.7, roughness: 0.45 })); caixa.castShadow = true; g.add(caixa);
  const t = canvasTex(512, 160), mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const pinta = () => { const c = t.image.getContext('2d'); c.fillStyle = '#3a0705'; c.fillRect(0, 0, 512, 160); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 128px ' + FONTE; if ('letterSpacing' in c) c.letterSpacing = '14px'; c.fillText('NO AR', 263, 88); t.needsUpdate = true; };
  pinta(); if (document.fonts && document.fonts.load) document.fonts.load('700 128px "Bebas Neue"').then(pinta).catch(() => {});
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.135), mat); face.position.z = 0.036; g.add(face);
  const aro = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.16, 0.012, 2, 0.006), std({ color: 0xb8924e, metalness: 1, roughness: 0.3 })); aro.position.z = 0.028; g.add(aro);
  return { g, mat, k: 0 };
}

function discoDeOuro(wood, cor) {
  const g = new THREE.Group(), mold = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.37, 0.025, 2, 0.008), wood); mold.castShadow = true; g.add(mold);
  const fundo = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 0.325), std({ color: 0x1a2320, roughness: 0.95 })); fundo.position.z = 0.0135; g.add(fundo);
  const t = canvasTex(256, 256), c = t.image.getContext('2d'); c.fillStyle = '#d6a23a'; c.fillRect(0, 0, 256, 256);
  for (let r = 44; r < 126; r += 2.2) { c.strokeStyle = `rgba(${r % 9 < 3 ? '255,236,170' : '110,74,10'},${0.18 + Math.random() * 0.25})`; c.lineWidth = 1; c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke(); }
  c.fillStyle = cor; c.beginPath(); c.arc(128, 128, 42, 0, 7); c.fill(); c.fillStyle = '#e9d9a8'; c.beginPath(); c.arc(128, 128, 5, 0, 7); c.fill();
  const disco = new THREE.Mesh(new THREE.CircleGeometry(0.105, 48), std({ map: t, metalness: 0.95, roughness: 0.32 })); disco.position.set(0, 0.03, 0.016); g.add(disco);
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.032), std({ color: 0xc9a55c, metalness: 1, roughness: 0.35 })); placa.position.set(0, -0.125, 0.016); g.add(placa);
  return g;
}

// Microfone de fita num pedestal: corpo em pílula com grade, garfo e a plaquinha da emissora em cima.
function microfone() {
  const g = new THREE.Group(), cromo = std({ color: 0xc3c9ca, metalness: 1, roughness: 0.24 }), preto = std({ color: 0x121516, metalness: 0.6, roughness: 0.5 });
  const t = canvasTex(64, 128), c = t.image.getContext('2d'); c.fillStyle = '#9aa0a1'; c.fillRect(0, 0, 64, 128); c.fillStyle = '#1d2122'; for (let y = 3; y < 128; y += 8) c.fillRect(0, y, 64, 4.2);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2.2);
  const corpo = new THREE.Group(); corpo.scale.z = 0.7; g.add(corpo);
  const grade = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.085, 10, 28), std({ map: t, metalness: 0.9, roughness: 0.35 })); grade.castShadow = true; corpo.add(grade);
  for (const y of [-0.047, 0, 0.047]) { const a = new THREE.Mesh(new THREE.TorusGeometry(0.0508, 0.0042, 8, 40), cromo); a.rotation.x = Math.PI / 2; a.position.y = y; corpo.add(a); }
  for (const s of [-1, 1]) { const col = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.15, 0.012), cromo); col.position.set(0, 0, s * 0.0505); corpo.add(col); }
  const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.05, 20), preto); pe.position.y = -0.112; g.add(pe);
  const garfo = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.0058, 8, 28, Math.PI), cromo); garfo.rotation.z = Math.PI; garfo.position.y = 0.0; g.add(garfo);
  for (const s of [-1, 1]) { const pino = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), preto); pino.rotation.z = Math.PI / 2; pino.position.set(s * 0.066, 0, 0); g.add(pino); }
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.11, 12), cromo); haste.position.y = -0.128; g.add(haste);
  const luva = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 16), std({ color: 0xb8924e, metalness: 1, roughness: 0.3 })); luva.position.y = -0.2; g.add(luva);
  const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 3, 12), cromo); tubo.position.y = -1.72; tubo.castShadow = true; g.add(tubo);
  // plaquinha da emissora
  const pt = canvasTex(256, 80), pc = pt.image.getContext('2d'); pc.fillStyle = '#101314'; pc.fillRect(0, 0, 256, 80); pc.strokeStyle = '#c9a55c'; pc.lineWidth = 5; pc.strokeRect(5, 5, 246, 70); pc.fillStyle = '#e9c987'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.font = '700 54px ' + FONTE; if ('letterSpacing' in pc) pc.letterSpacing = '8px'; pc.fillText('BRAINS', 132, 44);
  const placa = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.032, 0.014, 2, 0.004), [preto, preto, preto, preto, std({ map: pt, metalness: 0.5, roughness: 0.45 }), preto]); placa.position.y = 0.115; g.add(placa);
  g.rotation.y = 0.35; g.scale.setScalar(1.25); return g;
}

// Bastidor: válvulas em cima, gravador de rolo, dois medidores, botões e a tela do alto-falante.
function bastidor(wood) {
  const g = new THREE.Group(), crespo = std({ color: 0x1a1f1e, metalness: 0.55, roughness: 0.7 }), painel = std({ color: 0x2c3331, metalness: 0.7, roughness: 0.5 }), baq = std({ color: 0x17110d, metalness: 0.2, roughness: 0.35 }), cromo = std({ color: 0xc3c9ca, metalness: 1, roughness: 0.25 });
  const corpo = new THREE.Mesh(new RoundedBoxGeometry(0.4, 3.2, 0.3, 2, 0.012), crespo); corpo.position.y = -1.6; corpo.castShadow = corpo.receiveShadow = true; g.add(corpo);
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new RoundedBoxGeometry(0.024, 3.2, 0.31, 1, 0.006), wood); l.position.set(s * 0.21, -1.6, 0); l.castShadow = true; g.add(l); }
  const chapa = (y, h) => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.36, h, 0.012, 2, 0.005), painel); m.position.set(0, y, 0.152); g.add(m); for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 8), cromo); p.rotation.x = Math.PI / 2; p.position.set(sx * 0.168, y + sy * (h / 2 - 0.012), 0.16); g.add(p); } };
  // válvulas
  const valvulas = [], vidro = std({ color: 0xffd9a0, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.3, depthWrite: false });
  [-0.13, -0.065, 0.0, 0.065].forEach((x, i) => {
    const h = i % 2 ? 0.05 : 0.07, soq = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.016, 16), baq); soq.position.set(x, 0.008, 0.03); g.add(soq);
    const bulbo = new THREE.Mesh(new THREE.CapsuleGeometry(0.0175, h, 6, 16), vidro); bulbo.position.set(x, 0.016 + h / 2 + 0.016, 0.03); g.add(bulbo);
    const placa = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, h * 0.8, 10), std({ color: 0x565c5c, metalness: 0.9, roughness: 0.5 })); placa.position.copy(bulbo.position); g.add(placa);
    const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, h * 0.34, 10), luz(1, 0.4, 0.1)); fil.position.set(x, 0.03, 0.03); g.add(fil); valvulas.push(fil);
  });
  const trafo = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.075, 0.09, 2, 0.008), crespo); trafo.position.set(0.14, 0.038, 0.02); trafo.castShadow = true; g.add(trafo);
  const brilho = new THREE.PointLight(0xff8a3a, 0, 1.1, 1.8); brilho.position.set(-0.03, 0.09, 0.12); g.add(brilho);
  // gravador de rolo
  chapa(-0.155, 0.27);
  const rt = canvasTex(256, 256), rc = rt.image.getContext('2d'); rc.clearRect(0, 0, 256, 256); rc.fillStyle = '#cfd4d4'; rc.beginPath(); rc.arc(128, 128, 126, 0, 7); rc.fill();
  rc.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; rc.beginPath(); rc.arc(128 + Math.cos(a) * 72, 128 + Math.sin(a) * 72, 34, 0, 7); rc.fill(); }
  rc.globalCompositeOperation = 'source-over'; rc.fillStyle = '#8d9494'; rc.beginPath(); rc.arc(128, 128, 30, 0, 7); rc.fill(); rc.fillStyle = '#2a2e2e'; for (let i = 0; i < 3; i++) { const a = i * 2.094; rc.beginPath(); rc.arc(128 + Math.cos(a) * 15, 128 + Math.sin(a) * 15, 5, 0, 7); rc.fill(); }
  const flange = std({ map: rt, metalness: 0.9, roughness: 0.3, alphaTest: 0.5, side: THREE.DoubleSide }), fita = std({ color: 0x3a2416, roughness: 0.5, metalness: 0.1 });
  const rolos = [-0.092, 0.092].map((x, i) => { const r = new THREE.Group(); r.position.set(x, -0.105, 0.172); const pk = new THREE.Mesh(new THREE.CylinderGeometry(i ? 0.044 : 0.062, i ? 0.044 : 0.062, 0.008, 32), fita); pk.rotation.x = Math.PI / 2; r.add(pk); const f = new THREE.Mesh(new THREE.CircleGeometry(0.078, 40), flange); f.position.z = 0.006; r.add(f); g.add(r); return r; });
  const cab = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.05, 0.03, 2, 0.008), cromo); cab.position.set(0, -0.235, 0.17); g.add(cab);
  for (const s of [-1, 1]) { const guia = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.022, 12), cromo); guia.rotation.x = Math.PI / 2; guia.position.set(s * 0.09, -0.215, 0.172); g.add(guia); }
  // medidores
  chapa(-0.4, 0.17);
  const vt = canvasTex(256, 168), vc = vt.image.getContext('2d'); vc.fillStyle = '#efe2bd'; vc.fillRect(0, 0, 256, 168); vc.strokeStyle = '#1c1a14'; vc.lineWidth = 4; vc.beginPath(); vc.arc(128, 190, 130, Math.PI * 1.22, Math.PI * 1.6); vc.stroke(); vc.strokeStyle = '#c22a1c'; vc.lineWidth = 7; vc.beginPath(); vc.arc(128, 190, 130, Math.PI * 1.6, Math.PI * 1.78); vc.stroke();
  vc.fillStyle = '#1c1a14'; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.22 + i * 0.07); vc.save(); vc.translate(128 + Math.cos(a) * 130, 190 + Math.sin(a) * 130); vc.rotate(a + Math.PI / 2); vc.fillRect(-1.5, -14, 3, 14); vc.restore(); } vc.font = '700 30px ' + FONTE; vc.textAlign = 'center'; vc.fillText('VU', 128, 138);
  const vu = [-0.088, 0.088].map((x) => {
    const mold = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.105, 0.02, 2, 0.008), baq); mold.position.set(x, -0.4, 0.162); g.add(mold);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.132, 0.087), new THREE.MeshBasicMaterial({ map: vt, toneMapped: false })); face.position.set(x, -0.4, 0.1725); g.add(face);
    const eixo = new THREE.Group(); eixo.position.set(x, -0.452, 0.174); const n = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.082, 0.001), new THREE.MeshBasicMaterial({ color: 0x15130e })); n.position.y = 0.041; eixo.add(n); g.add(eixo);
    return { eixo, face, a: 0 };
  });
  // botões e luzes-piloto
  chapa(-0.575, 0.13);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.022, 24), baq); b.rotation.x = Math.PI / 2; b.position.set(-0.118 + i * 0.062, -0.585, 0.168); g.add(b); const risco = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.016, 0.002), luz(0.9, 0.85, 0.7)); risco.position.set(-0.118 + i * 0.062 + Math.sin(i * 1.7) * 0.008, -0.578, 0.18); g.add(risco); }
  const pilotos = [[0.125, -0.56, 1.6, 0.25, 0.12], [0.125, -0.605, 1.5, 0.95, 0.3]].map(([x, y, r, gg, b]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 12, 10), luz(r, gg, b)); m.position.set(x, y, 0.163); g.add(m); return { m, cor: [r, gg, b] }; });
  // tela do alto-falante
  const tt = canvasTex(64, 64), tc = tt.image.getContext('2d'); tc.fillStyle = '#6b5a3c'; tc.fillRect(0, 0, 64, 64); for (let i = 0; i < 64; i += 4) { tc.fillStyle = 'rgba(30,22,10,.5)'; tc.fillRect(i, 0, 1.6, 64); tc.fillRect(0, i, 64, 1.6); }
  tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.repeat.set(7, 12);
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.62), std({ map: tt, roughness: 0.95 })); tela.position.set(0, -1.0, 0.152); g.add(tela);
  for (const y of [-0.685, -1.315]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.01, 0.01), std({ color: 0xb8924e, metalness: 1, roughness: 0.32 })); f.position.set(0, y, 0.155); g.add(f); }
  g.rotation.y = -0.22;
  return { g, valvulas, brilho, rolos, vu, pilotos };
}

// Dial de sintonia na testeira do móvel: vidro âmbar aceso por trás, escala e um ponteiro vermelho.
function dial() {
  const g = new THREE.Group(), t = canvasTex(1024, 64), mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const pinta = () => {
    const c = t.image.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#f6cf85'); gr.addColorStop(1, '#d99a3e'); c.fillStyle = gr; c.fillRect(0, 0, 1024, 64);
    c.fillStyle = '#2a1a08'; for (let i = 0; i <= 100; i++) { const x = 30 + i * 9.64, alto = i % 10 === 0 ? 20 : i % 5 === 0 ? 14 : 8; c.fillRect(x - (i % 10 === 0 ? 1.5 : 0.8), 6, i % 10 === 0 ? 3 : 1.6, alto); }
    c.font = '700 26px ' + FONTE; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; ['55', '60', '70', '80', '90', '100', '110', '120', '140', '160', 'kHz'].forEach((s, i) => c.fillText(s, 30 + i * 96.4, 56));
    t.needsUpdate = true;
  };
  pinta(); if (document.fonts && document.fonts.load) document.fonts.load('700 26px "Bebas Neue"').then(pinta).catch(() => {});
  const vidro = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.05), mat); g.add(vidro);
  const agulha = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.052, 0.003), luz(1.7, 0.16, 0.1)); agulha.position.z = 0.003; g.add(agulha);
  return { g, mat, agulha, vidro, larg: 1 };
}

export function createStudio(wood) {
  const group = new THREE.Group(), muro = parede(wood); group.add(muro);
  const cortinas = [cortina(-1), cortina(1)]; for (const c of cortinas) group.add(c);
  const noAr = letreiro(); group.add(noAr.g);
  const discos = [discoDeOuro(wood, '#7a1b16'), discoDeOuro(wood, '#1d3b4a')]; for (const d of discos) group.add(d);
  const mic = microfone(); group.add(mic);
  const rack = bastidor(wood); group.add(rack.g);
  const d = dial(); group.add(d.g);
  return {
    group,
    // edge: meia largura do móvel; top: topo da primeira fileira; beamY: testeira; bottom: pé do móvel; slack: sobra de tela ao lado do móvel
    layout({ edge, top, beamY, bottom, slack, dist, big, wideRow }) {
      muro.position.y = bottom + 0.78;
      const borda = (edge + 0.12 + Math.max(0, slack)) * (1 + 0.83 / Math.max(2, dist));
      for (const c of cortinas) { c.position.set(c.userData.lado * (borda + 0.42), bottom + 2.2, -0.8); c.visible = slack > 0.05; }
      const folga = !big && wideRow > 2.3;
      noAr.g.visible = folga; noAr.g.position.set(-(edge - 0.3), beamY + 0.3, -0.9);
      discos.forEach((x, i) => { x.visible = folga; x.position.set(edge - 0.2 - i * 0.38, beamY + 0.3 - i * 0.03, -0.92); x.rotation.z = i ? 0.02 : -0.015; });
      mic.visible = !big && slack > 0.24; mic.position.set(-(edge + 0.14 + slack * 0.5), top - 0.72, 0.12);
      rack.g.visible = !big && slack > 0.2; rack.g.scale.setScalar(0.8); rack.g.position.set(edge + 0.1 + 0.17 + Math.max(0, slack - 0.3) * 0.5, top - 0.42, -0.12);
      d.g.visible = !big; d.larg = Math.max(0.6, wideRow - 0.36); d.vidro.scale.x = d.larg; d.g.position.set(0, beamY, 0.3145);
    },
    // nivel: a voz mais alta da sala (0..1); musica: rádio tocando; ar: programa no ar; chamada: há gente na sala; k: o quanto a sala está acesa
    get rack() { return rack.g.visible; },
    update(t, dt, { nivel = 0, musica = false, ar = false, chamada = false, k = 1 }) {
      noAr.k += ((ar ? 1 : 0) - noAr.k) * Math.min(1, dt * 6); const pisca = ar ? 0.93 + 0.07 * Math.sin(t * 31) : 1, e = noAr.k * pisca; noAr.mat.color.setRGB(0.2 + 2.3 * e, 0.035 + 0.5 * e, 0.03 + 0.34 * e);
      const quente = chamada ? 0.45 + 0.55 * Math.min(1, nivel * 1.4) : 0.16;
      rack.valvulas.forEach((v, i) => { const f = quente * (0.9 + 0.1 * Math.sin(t * (7 + i * 1.3) + i)); v.material.color.setRGB(2.4 * f, 0.9 * f, 0.22 * f); }); rack.brilho.intensity = quente * 0.5;
      rack.vu.forEach((v, i) => { const want = chamada ? Math.min(1, nivel * (i ? 0.9 : 1.05) + (musica ? 0.2 + Math.abs(Math.sin(t * 5.1 + i * 1.7)) * 0.22 : 0)) : 0; v.a += (want - v.a) * Math.min(1, dt * (want > v.a ? 13 : 4.5)); v.eixo.rotation.z = 0.72 - v.a * 1.4; v.face.material.color.setScalar(chamada ? 1.05 : 0.3); });
      const gira = musica && chamada ? 2.4 : 0; rack.rolos[0].rotation.z -= gira * dt; rack.rolos[1].rotation.z -= gira * dt * 1.35;
      rack.pilotos.forEach((p, i) => { const f = chamada ? (i ? 1 : ar ? 0.6 + 0.4 * Math.sin(t * 6) : 0.12) : 0.1; p.m.material.color.setRGB(p.cor[0] * f, p.cor[1] * f, p.cor[2] * f); });
      const b = (chamada ? 1.12 : 0.4) * (0.75 + 0.25 * k); d.mat.color.setRGB(b, b * 0.94, b * 0.8);
      d.agulha.position.x = d.larg * 0.44 * (Math.sin(t * 0.045) * 0.75 + Math.sin(t * 0.017 + 2) * 0.25 + (musica ? Math.sin(t * 0.9) * 0.02 : 0));
    },
  };
}
