// A chamada como cena: uma prateleira de potes, uma cabeça por pessoa.
// Cada aparelho desenha a cena inteira. Pela rede só passam a voz (como antes) e, de quem está com a câmera
// ligada, uma dúzia de números por instante (giro da cabeça, olhos, sobrancelhas). Nenhum vídeo de rosto é enviado.
// A boca segue a voz de cada um, medida aqui mesmo no som que chega.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { CABECAS, abrePacote, presos, densidade, LUZ, realca, soltos, vesteFio, materialFio, bigodeFios } from './pele.js?v=0.56.0';
import { CLIMAS, climaDaHora, copia, mistura, criaReflexo } from './clima.js?v=0.56.0';
import { createPost, jarKit, createNeon, createVines, createMotes, LOOKS, parseLook, makeLook, buildExtras, createLamp, createXmas } from './cenario.js?v=0.56.0';
import { createStudio } from './estudio.js?v=0.56.0';
import { acende, balcao, embarque, regua, pulpito, armario, PULPITO } from './mobilia.js?v=0.56.0';
import { veste, gasta, afina, madeira, ESPELHO } from './materia.js?v=0.56.0';
import { painel as criaPainel } from './painel.js?v=0.56.0';
import { createCaos } from './caos.js?v=0.56.0';
import * as objetos from './objetos.js?v=0.56.0';
import { USED, U, talhar, ouvir, calada, articular, Camera, daCamera, CAM, EMO, H, LIMITE, emotar as emote, sentir, molas, Mola, JEITO, silaba, daSilaba } from './rosto.js?v=0.56.0';
import { canto } from './canto.js?v=0.56.0';

const T = (window.Telepatia = window.Telepatia || {});
const log = (text) => { if (T.log) T.log('cena', text); };

const CAST = { capita: 'A Capitã', forasteiro: 'O Forasteiro', cientista: 'A Cientista', viajante: 'A Viajante', diplomata: 'A Diplomata', anciao: 'O Ancião', mecanico: 'O Mecânico', piloto: 'O Piloto', t1: 'Turma 1', t2: 'Turma 2', t3: 'Turma 3' };      // t1 a t3 são cifradas: ver turma.js
// Tempos do combinado.
const TIRED_MS = 5 * 60e3, SLEEP_MS = 15 * 60e3;          // sem falar: cansa, depois dorme
const DUST_FROM = 3, DUST_FULL = 14, YELLOW_FROM = 30, YELLOW_FULL = 60;   // dias fora
const DAY = 86400e3;
const SHELF_KEY = 'brains-prateleira';

const DX = 0.46, DY = 0.66, NECK = -0.275;
// A água é a mesma para todo mundo: clara, de rio. Só muda com o abandono (amarela).
const WATER = new THREE.Color(0x2f9aa0), STALE = new THREE.Color(0xc9b534), GLOW = new THREE.Color(0x4fdcdc), STALE_GLOW = new THREE.Color(0xd6c22a), SONO = new THREE.Color(0x6f86ff);

let renderer, scene, camera, canvas, host, labels, loader, raf = 0, lastDraw = 0, resizer = null;
let audioCtx = null, shelves = [], shared = null;
let post = null, lights = null, neon = null, vines = [], motes = null, lamps = [], xmas = null, studio = null, caos = null, layoutSig = '';
const upU = { value: new THREE.Vector3(0, 1, 0) }, mouse = { x: 0, y: 0, tx: 0, ty: 0 };
const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let reflexo = null;                // o que o latão, o esmalte e o vidro do painel refletem
let espelhoSala = null, CL = null, climaNome = '', climaQuer = '';      // CL: os números do clima de agora (clima.js), já no meio da troca, se houver uma
const CCHAVE = 'brains-cena-luz'; try { climaQuer = localStorage.getItem(CCHAVE) || ''; } catch (_) { /* sem armazenamento */ } if (!CLIMAS[climaQuer]) climaQuer = '';
function escolheClima(v) { climaQuer = CLIMAS[v] ? v : ''; try { if (climaQuer) localStorage.setItem(CCHAVE, climaQuer); else localStorage.removeItem(CCHAVE); } catch (_) { /* sem armazenamento */ } }
function andaClima(dt) {
  const d = new Date(), nome = debug.clima || climaQuer || climaDaHora(debug.hour !== undefined ? debug.hour : d.getHours() + d.getMinutes() / 60), alvo = CLIMAS[nome];
  if (nome !== climaNome) { climaNome = nome; if (!CL) CL = copia(alvo); reflexo = espelhoSala.pinta(alvo.sala); scene.environment = reflexo; }
  mistura(CL, alvo, debug.clima ? 1 : Math.min(1, dt * 2.2)); scene.environmentIntensity = CL.ambiente;
}
const debug = {};                  // para testes: debug.hour força a hora do dia
const people = new Map();          // id -> pessoa na prateleira
const models = new Map();          // personagem -> promessa do arquivo
let order = [];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lookOf = (str) => parseLook(str, CAST), cleanLook = (str) => makeLook(lookOf(str));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// ---------- memória da prateleira ----------
// Cada aparelho lembra quem já passou por aqui e quando foi visto pela última vez.
function readShelf() { try { const s = JSON.parse(localStorage.getItem(SHELF_KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (_) { return {}; } }
function remember(list) {
  const shelf = readShelf(), now = Date.now();
  for (const p of list) if (p.name && p.online !== false && !p.bot) { const k = p.name.toLowerCase(), old = shelf[k]; shelf[k] = { n: p.name, h: p.head, t: now }; if (old && old.d) shelf[k].d = old.d; }
  try { localStorage.setItem(SHELF_KEY, JSON.stringify(shelf)); } catch (_) { /* sem armazenamento */ }
  return shelf;
}

// O que outro aparelho lembra entra na minha lista; vale a visita mais recente de cada pessoa.
function merge(list) {
  if (!Array.isArray(list)) return;
  const shelf = readShelf(), now = Date.now(); let changed = false;
  for (const s of list.slice(0, 40)) {
    if (!s || typeof s.n !== 'string' || !s.n.trim() || typeof s.t !== 'number' || !(s.t > 0) || s.t > now) continue;
    const key = s.n.trim().slice(0, 32).toLowerCase(), old = shelf[key];
    const gone = typeof s.d === 'number' && s.d > 0 && s.d <= now ? s.d : 0, next = !old || s.t > old.t ? { n: s.n.trim().slice(0, 32), h: cleanLook(s.h), t: s.t } : { n: old.n, h: old.h, t: old.t };
    const d = Math.max(gone, (old && old.d) || 0); if (d) next.d = d;
    if (!old || next.t !== old.t || (next.d || 0) !== (old.d || 0)) { shelf[key] = next; changed = true; }
  }
  if (changed) { try { localStorage.setItem(SHELF_KEY, JSON.stringify(shelf)); } catch (_) { /* sem armazenamento */ } }
}
// Tirar um pote da prateleira. Fica anotado quando foi, para os outros aparelhos tirarem também;
// se a pessoa entrar de novo depois disso, o pote volta sozinho.
function forget(name) {
  const shelf = readShelf(), k = String(name || '').toLowerCase(); if (!shelf[k]) return;
  shelf[k].d = Date.now();
  try { localStorage.setItem(SHELF_KEY, JSON.stringify(shelf)); } catch (_) { /* sem armazenamento */ }
  if (api.onForget) api.onForget();
}
const shelfList = () => Object.values(readShelf()).filter((s) => s && s.n).sort((a, b) => b.t - a.t).slice(0, 40);

// ---------- peças do pote ----------
function dustTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 2600; i++) {
    const a = Math.random() * 0.5 + 0.1, r = Math.random() * 1.6 + 0.3;
    g.fillStyle = `rgba(214,205,184,${a})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 26; i++) {       // teias e riscos
    g.strokeStyle = 'rgba(220,214,200,0.25)'; g.lineWidth = 0.6; g.beginPath();
    const x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); g.lineTo(x + Math.random() * 60 - 30, y + Math.random() * 60 - 30); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1.5); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const lathe = (pts, seg = 56) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
function parts() {
  if (shared) return shared;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  shared = {
    // base torneada: pé, canaleta da luz de estado, corpo onde vai a plaquinha, e o ombro que segura o vidro
    base: lathe([[0, -0.385], [0.211, -0.385], [0.2148, -0.3835], [0.2162, -0.38], [0.2155, -0.3762], [0.213, -0.3745], [0.2075, -0.374], [0.2065, -0.3725], [0.2065, -0.3685], [0.2085, -0.3672], [0.2088, -0.365], [0.2075, -0.335], [0.206, -0.3295], [0.202, -0.3255], [0.1965, -0.3235], [0.1925, -0.3225], [0.1915, -0.32], [0.1912, -0.308], [0.189, -0.306], [0, -0.306]], 96),
    trim: new THREE.TorusGeometry(0.2005, 0.0026, 10, 96), foot: new THREE.TorusGeometry(0.2152, 0.0014, 8, 96),
    finial: lathe([[0, 0.2085], [0.03, 0.2065], [0.0315, 0.2085], [0.03, 0.2105], [0.012, 0.2135], [0.0075, 0.218], [0.0085, 0.221], [0.013, 0.2255], [0.0148, 0.2315], [0.013, 0.2375], [0.0075, 0.2418], [0, 0.243]], 40),
    menisco: new THREE.TorusGeometry(0.1712, 0.0019, 8, 96),
    placa: new THREE.CylinderGeometry(0.2094, 0.2098, 0.0305, 40, 1, true, -0.62, 1.24),
    ring: new THREE.TorusGeometry(0.1825, 0.0062, 14, 96),
    gasket: new THREE.TorusGeometry(0.1768, 0.0045, 10, 96),
    collar: lathe([[0, -0.312], [0.106, -0.312], [0.1065, -0.306], [0.104, -0.3035], [0.0985, -0.3025], [0.097, -0.3], [0.0965, -0.288], [0.094, -0.2795], [0.0885, -0.2735], [0.0815, -0.2712], [0, -0.2712]], 72),
// cúpula lisa: uma curva só, do cilindro ao topo
    glass: lathe([[0.176, -0.3], [0.176, 0.04], ...Array.from({ length: 27 }, (_, i) => { const a = i / 26 * Math.PI / 2; return [Math.max(0.0008, 0.176 * Math.cos(a) ** 0.78), 0.075 + 0.134 * Math.sin(a) ** 0.78]; })], 96),
    water: new THREE.CylinderGeometry(0.1722, 0.1722, 0.4, 72, 1, true),
    surface: new THREE.CircleGeometry(0.1722, 72),
    bolt: new THREE.CylinderGeometry(0.0065, 0.0065, 0.006, 8),
    status: new THREE.TorusGeometry(0.2078, 0.0028, 10, 96),
    pad: new THREE.RingGeometry(0.1, 0.158, 48),
    poolG: new THREE.PlaneGeometry(1.5, 1.5),
    kit: jarKit(),
    bubble: new THREE.SphereGeometry(0.007, 10, 8),
    metal: std({ color: 0x46524f, metalness: 1, roughness: 0.5, roughnessMap: brushed(), envMap: scene.environment, envMapIntensity: 0.75 }),
    steel: std({ color: 0xc3cfcb, metalness: 1, roughness: 0.2, envMap: scene.environment, envMapIntensity: 0.6 }),
    latao: std({ color: 0xd9a75c, metalness: 1, roughness: 0.26, envMap: scene.environment, envMapIntensity: 0.8 }),
    rubber: std({ color: 0x0c0e0d, metalness: 0, roughness: 0.9 }),
    // Vidro em duas camadas: um véu claro e, por cima, só os reflexos do ambiente.
    glassMat: new THREE.MeshBasicMaterial({ color: 0xe9fffb, transparent: true, opacity: 0.03, depthWrite: false, side: THREE.DoubleSide }),
    shineMat: std({ color: 0xffffff, metalness: 1, roughness: 0.04, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 3 }),
    bubbleMat: std({ color: 0xffffff, metalness: 1, roughness: 0.1, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 2 }),
    wood: std({ map: objetos.woodTexture('#5c3b23', '26,13,6', 1024), roughness: 0.62, metalness: 0.05 }),
    post: std({ color: 0x33271c, metalness: 0.3, roughness: 0.6 }),
    dust: dustTexture(),
  };
  shared.dust.repeat.set(3, 1.5);
  return shared;
}
// Metal escovado: riscos finos em volta da base, na rugosidade.
function brushed() {
  const k = document.createElement('canvas'); k.width = 8; k.height = 256; const g = k.getContext('2d');
  for (let y = 0; y < 256; y++) { const v = 150 + Math.random() * 105; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 8, 1); }
  const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1.5); return t;
}
// Plaquinha gravada na base, com o nome aceso por trás.
function engrave(p) {
  const name = (p.name && p.name !== '?' ? p.name : p.me ? 'você' : '').toUpperCase(); if (p.engraved === name) return; p.engraved = name;
  const k = p.plateTex.image, g = k.getContext('2d'), W = k.width, Hh = k.height;
  g.fillStyle = '#050807'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#6d5732'; g.lineWidth = 5; g.beginPath(); g.roundRect(10, 10, W - 20, Hh - 20, 26); g.stroke();
  g.fillStyle = '#6d5732'; for (const x of [42, W - 42]) { g.beginPath(); g.arc(x, Hh / 2, 8, 0, 7); g.fill(); }
  let size = 74; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; if ('letterSpacing' in g) g.letterSpacing = '10px';
  do { g.font = `700 ${size}px Inter, "Segoe UI", system-ui, sans-serif`; size -= 4; } while (g.measureText(name).width > W - 150 && size > 26);
  g.fillText(name, W / 2 + 5, Hh / 2 + 4); p.plateTex.needsUpdate = true;
}
function buildJar(p) {
  const s = parts(), g = new THREE.Group();
  const add = (geo, mat, y, order) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (order) m.renderOrder = order; g.add(m); return m; };
  const base = add(s.base, s.metal, 0); base.castShadow = base.receiveShadow = true;
  add(s.ring, s.steel, -0.302).rotation.x = Math.PI / 2; add(s.gasket, s.rubber, -0.294).rotation.x = Math.PI / 2;
  add(s.collar, s.steel, 0).castShadow = true;
  add(s.trim, s.latao, -0.3262).rotation.x = Math.PI / 2; add(s.foot, s.latao, -0.38).rotation.x = Math.PI / 2; add(s.finial, s.latao, 0).castShadow = true;
  const face = document.createElement('canvas'); face.width = 1024; face.height = 124; p.plateTex = new THREE.CanvasTexture(face); p.plateTex.colorSpace = THREE.SRGBColorSpace; p.plateTex.anisotropy = 8;
  p.plateMat = new THREE.MeshStandardMaterial({ map: p.plateTex, emissiveMap: p.plateTex, emissive: 0x000000, metalness: 0.2, roughness: 0.4 });
  add(s.placa, p.plateMat, -0.3505);
  // anel de luz em volta da base: diz o estado da pessoa (ligada, falando, muda, fora)
  p.ringMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  add(s.status, p.ringMat, -0.3705).rotation.x = Math.PI / 2;
  // a luz do fundo do pote, e a poça de luz que ela deixa na prateleira
  p.padMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  add(s.pad, p.padMat, -0.3052).rotation.x = -Math.PI / 2;
  // o líquido, com luz própria
  p.liquid = s.kit.liquid(p.seed, false); add(s.water, p.liquid, -0.1, 5);
  p.poolMat = s.kit.poca(p.seed, p.liquid.uniforms); add(s.poolG, p.poolMat, -0.3805, 1).rotation.x = -Math.PI / 2;
  p.fundoMat = s.kit.fundo(p.seed, p.liquid.uniforms); p.fundo = add(s.water, p.fundoMat, -0.1); p.fundo.scale.set(1.003, 1, 1.003); p.fundo.visible = false;
  p.liquidTop = s.kit.liquid(p.seed, true); for (const k of ['uTint', 'uGlow', 'uLight']) p.liquidTop.uniforms[k] = p.liquid.uniforms[k];
  add(s.surface, p.liquidTop, 0.1, 5).rotation.x = -Math.PI / 2;
  // a linha onde a água encosta no vidro, e bolhinhas finas subindo o tempo todo
  p.meniscoMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  add(s.menisco, p.meniscoMat, 0.1, 6).rotation.x = Math.PI / 2;
  p.fizzMat = s.kit.fizz(p.seed, p.liquid.uniforms.uGlow, p.liquid.uniforms.uLight); p.fizz = new THREE.Points(s.kit.fizzG, p.fizzMat); p.fizz.frustumCulled = false; p.fizz.renderOrder = 5; g.add(p.fizz);
  add(s.glass, s.glassMat, 0, 6); add(s.glass, s.kit.glass, 0, 7);
  p.jarU = { value: new THREE.Color(0) }; p.shadeU = { value: new THREE.Vector2(1, 1) };
  p.skinU = { value: new THREE.Vector4(1, 1, 1, 0) }; p.hairU = { value: new THREE.Vector4(1, 1, 1, 0) }; p.glow = GLOW.clone(); p.water = WATER.clone();
  p.dustMat = new THREE.MeshBasicMaterial({ map: s.dust, transparent: true, opacity: 0, depthWrite: false });
  add(s.glass, p.dustMat, 0, 8).scale.set(1.004, 1.002, 1.004);
  p.bubbles = [];
  for (let i = 0; i < 7; i++) { const b = add(s.bubble, s.bubbleMat, -1, 4); b.visible = false; b.userData = { life: 0 }; p.bubbles.push(b); }
  p.pivot = new THREE.Group(); p.pivot.position.y = -0.24; g.add(p.pivot);
  p.clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); p.teethClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  p.jar = g; scene.add(g);
}

// ---------- cabeças ----------
// O arquivo é um busto: acha onde fica a cabeça (do queixo para cima) para centrar ela no pote.
function measureHead(root) {
  root.updateMatrixWorld(true);
  const top = new THREE.Box3().setFromObject(root).max.y, box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !/body|base|skin/i.test((o.material && o.material.name) || o.name)) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.y > top - 0.21) box.expandByPoint(v); }
  });
  root.userData.head = box.isEmpty() ? { x: 0, z: 0, top } : { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, top };
  // Até onde vão os dentes de cima: os de baixo são os que descem com o queixo. A cena mostra só os de cima;
  // a fileira de baixo, sem lábio que a cubra direito, roubava a cena toda vez que a boca abria.
  let teethY = null;
  root.traverse((o) => {
    if (!o.isMesh || !/teeth/i.test(o.name + ((o.material && o.material.name) || '')) || !o.morphTargetDictionary || o.morphTargetDictionary.jawOpen === undefined) return;
    const pos = o.geometry.attributes.position, d = o.geometry.morphAttributes.position[o.morphTargetDictionary.jawOpen];
    for (let i = 0; i < pos.count; i++) { if (Math.abs(d.getY(i)) + Math.abs(d.getZ(i)) > 1e-5) continue; v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (teethY === null || v.y < teethY) teethY = v.y; }
  });
  root.userData.teethY = teethY;
  // medidas do rosto, para encaixar óculos, chapéu, fone, bigode
  const hb = root.userData.head, A = { cx: hb.x, cz: hb.z, top, earX: box.isEmpty() ? 0.075 : (box.max.x - box.min.x) / 2, eyeX: 0.032, eyeY: top - 0.115, eyeZ: hb.z + 0.08, eyeR: 0.013, noseY: top - 0.15, noseZ: hb.z + 0.1 };
  root.traverse((o) => {
    if (!o.isMesh) return; const n = ((o.material && o.material.name) || '') + o.name;
    if (/high-poly/i.test(n)) { const b = new THREE.Box3().setFromObject(o); A.eyeR = (b.max.y - b.min.y) / 2; A.eyeY = (b.max.y + b.min.y) / 2; A.eyeZ = b.max.z; A.eyeX = (b.max.x - b.min.x) / 2 - A.eyeR; }
  });
  let nz = -1e9;
  root.traverse((o) => {
    if (!o.isMesh || !/body|base|skin/i.test((o.material && o.material.name) || o.name)) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (Math.abs(v.x - A.cx) < 0.012 && v.y < A.eyeY - 0.012 && v.y > A.eyeY - 0.065 && v.z > nz) { nz = v.z; A.noseZ = v.z; A.noseY = v.y; } }
  });
  // Onde a aba de um chapéu assenta: uma fatia da cabeça, com o cabelo, um pouco abaixo do topo.
  const y0 = top - 0.062, ring = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || /eye|teeth|tongue|suit|shirt|dress|cloth|jacket|coat|sweater|blouse/i.test(((o.material && o.material.name) || '') + o.name)) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (Math.abs(v.y - y0) < 0.007) ring.expandByPoint(v); }
  });
  A.ring = ring.isEmpty() ? { y: y0, x: A.cx, z: A.cz, rx: 0.07, rz: 0.08 } : { y: y0, x: (ring.min.x + ring.max.x) / 2, z: (ring.min.z + ring.max.z) / 2, rx: (ring.max.x - ring.min.x) / 2, rz: (ring.max.z - ring.min.z) / 2 };
  root.userData.anchors = A; talhar(root, A);
  return root;
}
async function loadTurma(id) {
  if (models.has(id)) return models.get(id);
  const dado = T.turma ? await T.turma.cabeca(id).catch(() => null) : null; if (!dado) return null;      // sem a senha neste aparelho
  if (!models.has(id)) models.set(id, new Promise((ok, no) => loader.parse(dado, '', (gltf) => ok(measureHead(gltf.scene)), no)).catch((e) => { models.delete(id); throw e; }));
  return models.get(id);
}
function loadModel(id) {
  if (!CAST[id]) id = 'capita';
  if (!models.has(id)) {
    models.set(id, new Promise((resolve, reject) => {
      loader.load('avatars/' + id + '.glb?v=0.56.0', (gltf) => resolve(measureHead(gltf.scene)), undefined, () => { models.delete(id); reject(new Error('não carregou ' + id)); });
    }));
  }
  return models.get(id);
}
async function dress(p) {
  const want = lookOf(p.head).base, token = (p.token = (p.token || 0) + 1);
  let src;
  try { src = (/^t\d$/.test(want) && await loadTurma(want)) || await loadModel(/^t\d$/.test(want) ? 'capita' : want); } catch (err) { log(err.message); return; }
  if (p.token !== token || !people.has(p.id)) return;
  if (/^t\d$/.test(want) && T.turma && T.turma.perto) abrePacote(want, () => T.turma.perto(want));      // não espera: a cabeça aparece já e a pele em alta entra quando chegar
  undress(p);
  const model = src.clone(true), at = src.userData.head;
  model.position.set(-at.x, 0.24 - at.top, -at.z);     // topo da cabeça na altura 0 do pote, centrada
  p.meshes = []; p.peles = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(at.x, at.top - 0.13, at.z), 0.36); o.frustumCulled = true;      // folga para a careta mais exagerada; fora do quadro, nem é desenhada
    let m = (o.material = o.material.clone()); const n = m.name || o.name || '';
    if (/suit|shirt|dress|cloth|jacket|coat|sweater|blouse/i.test(n)) { o.visible = false; return; }
    if (o.morphTargetDictionary && o.morphTargetInfluences && o.morphTargetInfluences.length) { o.userData.map = USED.map((k) => o.morphTargetDictionary[k] ?? -1); o.morphTargetInfluences.fill(0); p.meshes.push(o); }
    // O arquivo marca tudo como translúcido; só pelos, cílios e córnea precisam disso.
    if (/high-poly|eye(?!b|l)/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.01; o.renderOrder = 1; m.envMapIntensity = 0.15; }
    else if (/brow|lash/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.02; o.renderOrder = 2; }
    else if (/hair|ponytail|bob|afro|braid|long|short/i.test(n)) { m.transparent = false; m.alphaTest = 0.55; m.depthWrite = true; m.side = THREE.DoubleSide; o.userData.hair = true; }
    else { m.transparent = false; m.depthWrite = true; m.alphaTest = 0; m.side = THREE.FrontSide; }
    const mouth = /teeth|tongue/i.test(n), teeth = /teeth/i.test(n);
    if (mouth) { m = o.material = new THREE.MeshBasicMaterial({ name: m.name, map: m.map }); m.color.setScalar(teeth ? 0.5 : 0.2); }      // sem luz de fora: o contraluz da janela entrava pela boca e pintava tudo de azul
    if (/tongue/i.test(n)) { p.tongue = o; o.userData.home = o.position.clone(); }      // a língua fica mais para dentro: boca aberta não é língua de fora
    m.clippingPlanes = teeth && src.userData.teethY !== null ? [p.clip, p.teethClip] : [p.clip];      // o pote corta no pescoço
    const tint = /body|base|skin/i.test(n) && !/eye|brow|lash/i.test(n) ? p.skinU : /hair|ponytail|bob|afro|braid|long|short|brow/i.test(n) ? p.hairU : undefined;
    if (/body|base|skin/i.test(n) && !mouth && !/eye|brow|lash/i.test(n) && m.color) { m.userData.base = m.color.clone(); p.peles.push(m); }
    if (!mouth) parts().kit.underlight(m, p.jarU, p.shadeU, upU, tint);  // e a luz do pote bate na cabeça
    realca(o, m, want, ligaPele);
    m.needsUpdate = true;
  });
  // Cabelo em duas passadas: o miolo, sólido, e por cima as pontas e a franja, translúcidas. Sem isso a borda fica serrilhada.
  const soft = [];
  model.traverse((o) => { if (o.isMesh && o.userData.hair) soft.push(o); });
  for (const o of soft) {
    const s = new THREE.Mesh(o.geometry, o.material.clone()); s.material.transparent = true; s.material.depthWrite = false; s.material.alphaTest = 0.03; s.renderOrder = 3;
    s.morphTargetInfluences = o.morphTargetInfluences; s.morphTargetDictionary = o.morphTargetDictionary;
    parts().kit.underlight(s.material, p.jarU, p.shadeU, upU, p.hairU); realca(o, s.material, want, ligaPele);
    s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); o.parent.add(s);
  }
  p.teethY = src.userData.teethY; p.anchors = src.userData.anchors;
  p.pintada = !p.meshes.some((o) => /brow/i.test(o.name));      // sobrancelha na própria pele: puxar demais borra
  p.model = model; p.dressed = want; p.pivot.add(model);
  const veste1 = (k) => { parts().kit.underlight(k.material, p.jarU, p.shadeU, upU, k.userData.anda ? undefined : p.hairU); vesteFio(k.material, ligaPele); k.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(at.x, at.top - 0.13, at.z), 0.3); k.frustumCulled = true; k.visible = ligaPele.value > 0; model.add(k); };
  if (/^t\d$/.test(want)) presos(want, p.meshes.find((o) => /body/i.test(o.material.name)), [p.clip]).then((k) => { if (p.model !== model || !k) return; p.presos = k; veste1(k); }).catch((e) => log('pelos: ' + e.message));
  if (CABECAS[want]) soltos(want, [p.clip]).then((k) => { if (p.model !== model || !k) return; parts().kit.underlight(k.material, p.jarU, p.shadeU, upU, p.hairU); vesteFio(k.material, ligaPele); p.fios = k; k.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(at.x, at.top - 0.13, at.z), 0.3); k.frustumCulled = true; k.visible = ligaPele.value > 0; model.add(k); }).catch((e) => log('fios: ' + e.message));
  applyLook(p);
}
// Cor de pele e de cabelo e acessórios, conforme o visual escolhido.
const tmpC = new THREE.Color();
function applyLook(p) {
  const L = lookOf(p.head); p.lookStr = p.head;
  const set = (u, hex, a) => { if (hex) { tmpC.set(hex); u.value.set(tmpC.r, tmpC.g, tmpC.b, a); } else u.value.set(1, 1, 1, 0); };
  set(p.skinU, LOOKS.s.itens[L.s][1], 0.92); set(p.hairU, LOOKS.c.itens[L.c][1], 2);
  if (!p.model) return;
  if (p.extras) { p.model.remove(p.extras); p.extras.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); p.extras = null; }
  if (L.e || L.t || L.f) { p.extras = buildExtras(L, p.anchors, LOOKS.c.itens[L.c][1]); p.extras.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); p.model.add(p.extras); }
  // nas cabeças novas o bigode é de fios; o tubo antigo fica para o modo Leve
  if (p.extras && L.f === 1 && p.dressed in CABECAS) for (const t of p.extras.children.filter((o) => o.userData.curva)) {
    const cor = LOOKS.c.itens[L.c][1] || 0x2a1a10, m = materialFio(cor, null, { claro: 0.75 }); parts().kit.underlight(m, p.jarU, p.shadeU, upU); vesteFio(m, ligaPele); const f = new THREE.Mesh(bigodeFios(t.userData.curva, 0.0052), m); f.position.copy(t.position); f.userData.lado = t.userData.lado; f.renderOrder = 4; f.frustumCulled = false; f.userData.fios = true; p.extras.add(f);
  }
  p.lab = L.f === 1 && p.extras ? labio(p) : null;
  pelos(p);
}
// O bigode anda com o lábio: três pontos da pele (o meio, em cima do lábio, e os dois cantos) dizem para onde cada forma leva a boca.
function labio(p) {
  const o = p.meshes.find((m) => /body|base|skin/i.test(m.material.name || m.name) && !/teeth/i.test(m.material.name + m.name)), B = p.anchors.boca, A = p.anchors, metades = p.extras.children.filter((m) => m.userData.lado); if (!o || !B || !metades.length || !o.geometry.morphAttributes.position) return null;
  const pos = o.geometry.attributes.position, alvo = [[A.cx, B.y + 0.009], [A.cx - 0.027, B.y + 0.003], [A.cx + 0.027, B.y + 0.003]], id = alvo.map(([x, y]) => { let q = 0, m = 1e9; for (let i = 0; i < pos.count; i++) { if (pos.getZ(i) < B.z - 0.035) continue; const d = Math.hypot(pos.getX(i) - x, pos.getY(i) - y); if (d < m) { m = d; q = i; } } return q; });
  const M = o.geometry.morphAttributes.position, leva = M.map((a) => id.map((i) => [a.getX(i), a.getY(i), a.getZ(i)])); for (const m of metades) if (!m.userData.casa) m.userData.casa = m.position.clone(); return { o, leva, metades, d: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] };
}
function andaBigode(p) {
  const { o, leva, metades, d } = p.lab, w = o.morphTargetInfluences; for (const v of d) v.fill(0);
  for (let i = 0; i < leva.length; i++) if (Math.abs(w[i]) > 1e-3) for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) d[k][e] += leva[i][k][e] * w[i];
  for (const m of metades) { const s = m.userData.lado, c = d[s < 0 ? 1 : 2], x = s * (c[0] - d[0][0]) / 0.027, y = (c[1] - d[0][1]) / 0.03; m.position.copy(m.userData.casa); m.position.x += d[0][0]; m.position.y += d[0][1]; m.position.z += d[0][2]; m.rotation.z = s * Math.max(-0.6, Math.min(0.6, Math.atan(y) * 0.85)); m.scale.x = Math.max(0.72, Math.min(1.3, 1 + x)); }
}
const ligaPele = { value: 1 };
function pelos(p) { const on = ligaPele.value > 0; if (p.fios) p.fios.visible = on; if (p.presos) p.presos.visible = on; if (p.extras && p.dressed in CABECAS) for (const o of p.extras.children) if (o.userData.fios) o.visible = on; else if (o.userData.curva) o.visible = !on; }
function undress(p) {
  if (!p.model) return;
  p.pivot.remove(p.model);
  p.model.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });   // malhas e texturas são do arquivo, que fica guardado
  p.model = null; p.meshes = []; p.extras = null; p.fios = null; p.presos = null; p.lab = null;
}

// ---------- voz ----------
function listen(p) {
  if (p.heard === p.track) return;
  if (p.source) { try { p.source.disconnect(); } catch (_) { /* já solto */ } }
  p.source = p.analyser = null; p.heard = p.track;
  if (!p.track || p.track.readyState !== 'live') return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    p.source = audioCtx.createMediaStreamSource(new MediaStream([p.track]));
    p.analyser = audioCtx.createAnalyser(); p.analyser.fftSize = 2048; p.analyser.smoothingTimeConstant = 0.45;
    p.source.connect(p.analyser);
  } catch (err) { log('sem medidor de voz: ' + err.message); }
}
// O que o som diz da boca fica em rosto.js; aqui só se pega o trecho mais recente.
function hear(p) {
  if (!p.analyser) { p.jaw = 0; if (p.v) for (const k in p.v) p.v[k] *= 0.5; return; }
  if (!p.wave) p.wave = new Float32Array(p.analyser.fftSize);
  p.analyser.getFloatTimeDomainData(p.wave); ouvir(p, p.wave, audioCtx.sampleRate, performance.now());
}

// ---------- quem está na prateleira ----------
function sync(list) {
  if (plain) { plain.names.replaceChildren(...list.filter((x) => x.name && !x.lobby).map((x) => { const n = el('span'); n.textContent = x.name; return n; })); return; }
  if (!scene) return;
  const shelf = remember(list), seen = new Set();
  const all = list.map((x) => Object.assign({ online: true }, x));
  const names = new Set(list.map((x) => (x.name || '').toLowerCase()));
  Object.values(shelf).filter((s) => s && s.n && !names.has(s.n.toLowerCase()) && !(s.d && s.d >= s.t)).sort((a, b) => b.t - a.t).slice(0, 40)
    .forEach((s) => all.push({ id: 'fora:' + s.n.toLowerCase(), name: s.n, head: s.h, online: false, since: s.t }));
  const now = performance.now();
  for (const x of all) {
    seen.add(x.id);
    let p = people.get(x.id);
    if (!p) {
      p = { id: x.id, cur: new Float32Array(USED.length), yaw: 0, pitch: 0, roll: 0, spoke: now, born: now, seed: Math.random() * 100, blinkAt: now + 1500, blink: 0, yawnAt: 0, wake: 0, meshes: [] };
      buildJar(p);
      p.label = el('div', 'cena-label'); p.plate = el('span', 'cena-plate'); p.time = el('small', 'cena-time'); p.label.append(p.plate, p.time); labels.append(p.label);
      if (!x.online && !x.lobby) { const del = el('button', 'cena-apagar', '×'); del.type = 'button'; del.title = 'Tirar este pote da prateleira'; del.addEventListener('click', () => { if (window.confirm('Tirar o pote de ' + p.name + ' da prateleira? Se essa pessoa entrar de novo, ele volta.')) forget(p.name); }); p.plate.after(del); }
      people.set(x.id, p);
      // Quem entra acorda: arregala os olhos por um instante.
      if (x.online) { p.wake = now; chegou(p, now); }
    }
    if (x.fake) p.fake = x.fake; if (x.quiet) p.spoke = now - x.quiet;
    if (x.online && p.online === false) { p.wake = now; p.spoke = now; chegou(p, now); } else if (!x.online && p.online === true) saiu(p, now);      // estava dormindo na prateleira e entrou
    Object.assign(p, { name: x.name || '?', head: x.head, online: x.online, me: !!x.me, peer: x.peer || null, track: x.track || null, dubla: !!x.dubla, since: x.since || 0 });
    p.lobby = !!x.lobby;
    engrave(p); p.plate.textContent = p.name; p.label.classList.toggle('fora', !p.online); p.label.classList.toggle('eu', p.me); p.label.classList.toggle('entrada', p.lobby);
    if (p.me && slot.parentNode !== p.label) p.label.append(slot);      // os controles ficam na base do meu pote
    if (p.dressed !== lookOf(p.head).base) dress(p); else if (p.lookStr !== p.head) applyLook(p);
    if (p.online) listen(p);
  }
  for (const [id, p] of people) if (!seen.has(id)) drop(p);
  order = all.map((x) => x.id);
  arrange();
}
function drop(p) {
  undress(p); p.token = -1;
  if (p.source) { try { p.source.disconnect(); } catch (_) { /* já solto */ } }
  scene.remove(p.jar); for (const m of [p.liquid, p.liquidTop, p.dustMat, p.ringMat, p.padMat, p.poolMat, p.fundoMat, p.plateMat, p.plateTex, p.meniscoMat, p.fizzMat]) m.dispose(); p.label.remove(); if (p.balao) p.balao.el.remove();
  people.delete(p.id);
}

// ---------- objetos da cena ----------
// Tudo 3D, na mesma luz dos potes, em cima de uma bancada embaixo das prateleiras:
// o terminal (chat), a TV (transmissão), o despertador (hora e tempo de chamada) e o rádio (música).
const props = {}, state = { host: '', palco: false, modo: 'auto', digita: false, rascunho: '', rola: 0, arquivos: 0, novos: 0, msgs: [], canal: 'geral', inCall: false, tela: false, big: false, music: false, unread: 0 }; debug.props = props; debug.camera = () => camera;
let desk = null, hover = null, tvRect = null, termRect = null;
const show = { on: false, brk: false };
function buildProps() {
  const m = objetos.materials(scene.environment, parts().metal.roughnessMap);
  const make = (name, act, tip) => { const g = new THREE.Group(); g.userData = { name, act, grow: 1 }; scene.add(g); const label = el('div', 'cena-label objeto'); label.append(el('span', 'cena-dica', tip)); labels.append(label); props[name] = { g, label, tip }; return g; };
  const g1 = make('chat', 'chat', 'Chat'); Object.assign(props.chat, objetos.terminal(g1, m));
  const g2 = make('tv', 'tv', 'TV: transmitir a tela'); Object.assign(props.tv, objetos.tv(g2, m));
  const g3 = make('clock', null, ''); Object.assign(props.clock, objetos.clock(g3, m));
  const g4 = make('radio', 'radio', 'Rádio: música'); Object.assign(props.radio, objetos.radio(g4, m));
  const g5 = make('mesa', null, ''); Object.assign(props.mesa, objetos.mesa(g5, m, (T.sons ? T.sons.lista : []).slice(0, 10), T.sons ? T.sons.traco : {}));
  const g6 = make('caixa', 'caixa', 'Arquivos'); Object.assign(props.caixa, objetos.caixa(g6, m)); props.caixa.nivel(state.arquivos || 0, state.novos || 0);
  paintSign();
  props.clock.label.append(clockSlot);
  paintTerm(true);
}
function paintSign() {
  const k = props.mesa && props.mesa.sign; if (!k) return;
  const on = show.on && !show.brk, brk = show.on && show.brk, g = k.g, w = 640, h = 160;
  const bg = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.55); if (on) { bg.addColorStop(0, '#ff5a48'); bg.addColorStop(1, '#c21a10'); } else if (brk) { bg.addColorStop(0, '#ffc25e'); bg.addColorStop(1, '#b8761a'); } else { bg.addColorStop(0, '#2b100e'); bg.addColorStop(1, '#160807'); }
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = on ? '#fff6ef' : brk ? '#3a2205' : '#6e332d'; g.font = '700 96px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = brk ? '2px' : '14px';
  g.fillText(brk ? 'INTERVALO' : 'NO AR', w / 2 + (brk ? 1 : 7), h / 2 + 5, w - 60); k.t.needsUpdate = true;
}
// A tela do terminal: o que há para ler, e o convite.
function paintTerm(cursor) {
  const t = props.chat && props.chat.term; if (!t) return;
  const g = t.g, W = t.c.width, Hh = t.c.height, on = state.inCall; g.setTransform(1, 0, 0, 1, 0, 0);
  const bg = g.createRadialGradient(W / 2, Hh / 2, 20, W / 2, Hh / 2, W * 0.62); bg.addColorStop(0, on ? '#0b2a1c' : '#07120d'); bg.addColorStop(1, on ? '#04120b' : '#030705'); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  g.textBaseline = 'alphabetic'; g.shadowColor = '#3dffa0'; g.shadowBlur = on ? 10 : 0; const F = (px, w = 600) => { g.font = `${w} ${px}px ui-monospace, "Cascadia Mono", Consolas, monospace`; };
  if (!on) { g.fillStyle = '#1e5c40'; F(54); g.fillText('brains', 48, Hh / 2 + 16); }
  else {
    const msgs = state.msgs || [], L = 48, R = W - 48; g.fillStyle = '#3fbf83'; F(30); g.fillText('# ' + (state.canal || 'geral'), L, 58);
    if (state.unread) { const s = state.unread > 99 ? '99+' : String(state.unread), n = s + (state.unread === 1 ? ' nova' : ' novas'); g.fillStyle = '#ffcf96'; F(30, 700); g.fillText(n, R - g.measureText(n).width, 58); }
    // as últimas mensagens, de baixo para cima, quebrando as linhas compridas
    F(40); const linhas = [];
    for (const m of msgs) { const nome = m.n + ': ', wN = g.measureText(nome).width; let linha = '', x0 = wN, first = true; for (const pal of String(m.t).replace(/\s+/g, ' ').slice(0, 220).split(' ')) { const tenta = linha ? linha + ' ' + pal : pal; if (g.measureText(tenta).width > R - L - x0 && linha) { linhas.push([first ? nome : '', linha, x0]); first = false; x0 = 28; linha = pal; } else linha = tenta; } linhas.push([first ? nome : '', linha, x0]); }
    const cabe = 5, rola = state.digita ? Math.max(0, Math.min(state.rola, linhas.length - cabe)) : 0; state.rola = rola; const vis = linhas.slice(Math.max(0, linhas.length - cabe - rola), linhas.length - rola); let y = 58 + 62;
    if (rola) { g.fillStyle = '#3fbf83'; F(26); g.fillText('▼', R - 20, Hh - 86); F(40); }
    for (const [nome, txt, x0] of vis) { g.save(); g.beginPath(); g.rect(L - 6, y - 44, R - L + 12, 60); g.clip(); if (nome) { g.fillStyle = '#ffcf96'; F(40, 700); g.fillText(nome, L, y); } g.fillStyle = '#a6ffd2'; F(40); g.fillText(txt, L + x0, y); g.restore(); y += 52; }
    if (!msgs.length) { g.fillStyle = '#4f9f78'; g.fillText('ninguém escreveu ainda', L, y); }
    g.fillStyle = '#a6ffd2'; F(40); g.fillText('>', L, Hh - 34); let fim = L + 34;
    if (state.digita) { let d = state.rascunho; while (d && g.measureText(d).width > R - L - 70) d = d.slice(1); g.fillStyle = '#e9fff5'; g.fillText(d, fim, Hh - 34); fim += g.measureText(d).width + 6; if (!state.rascunho) { g.fillStyle = '#4f9f78'; g.fillText('escreva e aperte Enter', fim + 30, Hh - 34); } g.fillStyle = '#a6ffd2'; }
    if (cursor) g.fillRect(fim, Hh - 62, 22, 32);
  }
  g.shadowBlur = 0; t.t.needsUpdate = true;
}
// A tela da TV desligada: na chamada, convida a transmitir.
function paintTv() {
  const t = props.tv && props.tv.idle; if (!t || t.was === state.inCall) return; t.was = state.inCall;
  const g = t.g, W = 768, Hh = 432, bg = g.createRadialGradient(W / 2, Hh / 2, 20, W / 2, Hh / 2, W * 0.6); g.setTransform(1, 0, 0, 1, 0, 0); bg.addColorStop(0, state.inCall ? '#123236' : '#0b1315'); bg.addColorStop(1, '#04080a'); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  if (state.inCall) {
    g.save(); g.translate(W / 2 - 66, 88); g.scale(5.5, 5.5); g.strokeStyle = '#8fe9da'; g.lineWidth = 1.5; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D('M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4M9 10.5l3-3 3 3M12 7.5V13')); g.restore();
    g.fillStyle = '#d9fbf4'; g.font = '600 54px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Transmitir tela', W / 2, 296);
  }
  t.t.needsUpdate = true;
}
function setProps(patch) { const was = state.big + '|' + state.tela + '|' + state.host, cx = state.arquivos + '|' + state.novos, nm = (state.msgs || []).length; Object.assign(state, patch); if (props.chat && (state.msgs || []).length > nm) props.chat.vivo = performance.now(); paintTerm(true); paintTv();
  if (props.caixa && cx !== state.arquivos + '|' + state.novos) { props.caixa.nivel(state.arquivos || 0, state.novos || 0); props.caixa.label.firstChild.textContent = state.novos ? (state.novos > 1 ? state.novos + ' arquivos novos' : 'Arquivo novo') : 'Arquivos' + (state.arquivos ? ' (' + state.arquivos + ')' : ''); props.caixa.label.classList.toggle('novo', !!state.novos); } if (was !== state.big + '|' + state.tela + '|' + state.host) arrange(); }
let blink = 0;
function animateProps(now, dt) {
  if (!props.clock) return;
  const d = new Date(), sec = d.getSeconds(), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
  if (props.clock.hora) props.clock.hora(d.getHours(), d.getMinutes(), sec % 2 === 0);
  const b = Math.floor(now / 500) % 2; if (b !== blink) { blink = b; paintTerm(!!b); }
  const r = props.radio, on = state.music && state.inCall, t = now / 1000;
  r.dial.material.emissiveIntensity += ((on ? 0.95 : state.inCall ? 0.16 : 0.03) - r.dial.material.emissiveIntensity) * 0.1;
  r.glow = (r.glow || 0) + ((on ? 1 : 0) - (r.glow || 0)) * Math.min(1, dt * 3); r.wave(t, r.glow);
  r.needle.position.x = 0.085 + (on ? Math.sin(t * 0.35) * 0.045 : -0.03);
  r.g.position.y = r.baseY + (on ? Math.abs(Math.sin(t * 6.2)) * 0.008 : 0);          // pula no ritmo
  r.ant.rotation.z = -0.5 + (on ? Math.sin(t * 12.4) * 0.05 : 0);
  if (on) r.knobs[0].rotation.z = Math.sin(t * 0.7) * 1.2;
  { const k = props.caixa, novo = state.novos > 0 && state.inCall, pulo = novo ? Math.abs(Math.sin(t * 3.4)) : 0; k.sobe = (k.sobe || 0) + ((novo ? 1 : 0) - (k.sobe || 0)) * Math.min(1, dt * 5); k.dossie.position.y = k.dossieY + k.sobe * (0.05 + pulo * 0.022); k.dossie.rotation.z = k.sobe * Math.sin(t * 3.4) * 0.07; k.dossieMat.emissiveIntensity = k.sobe * (0.35 + 0.3 * pulo); }
  props.chat.led.material.color.setHex(state.inCall ? 0x4dff9a : 0x143322);
  // medidores: a voz mais alta da sala; os dois ponteiros não andam colados
  let loud = 0; for (const p of people.values()) if (p.online) loud = Math.max(loud, p.jaw || 0);
  if (pulp && pulp.g.visible) { const h = people.get(state.host); pulp.anda(dt, h ? Math.max(h.jaw || 0, h.canta || 0) : 0); }
  if (studio) studio.update(t, dt, { nivel: loud, musica: on, ar: show.on && !show.brk, chamada: state.inCall, vozes: order.map((id) => people.get(id)).filter((p) => p && p.online).map((p) => Math.max(p.jaw || 0, p.canta || 0)), clima: CL, nome: climaNome, olho: camera ? camera.position.x * 1.6 : 0 });
  if (!(painel && painel.regua) || !state.inCall) document.body.classList.remove('teclas-no-painel');
  if (painel) { props.chat.g.visible = frente > 0; if (!palco.on) props.tv.g.visible = state.big || !!desliza; painel.anda(now, dt, { voz: loud, musica: on, inCall: state.inCall, tela: state.tela, on: show.on && !show.brk, brk: show.on && show.brk, arquivos: state.arquivos, novos: state.novos, msgs: state.msgs, unread: state.unread, sobre: hover && hover.part, caos: caos && caos.ligado }); } else { props.chat.g.visible = true; if (!palco.on) props.tv.g.visible = true; }
  props.mesa.vu.forEach((v, i) => { const want = state.inCall ? clamp(loud * (i ? 0.92 : 1) + (on ? 0.25 + Math.abs(Math.sin(t * 5.4 + i)) * 0.25 : 0)) : 0; v.a += (want - v.a) * Math.min(1, dt * (want > v.a ? 14 : 5)); v.n.rotation.z = 0.8 - v.a * 1.55; v.face.material.color.setScalar(state.inCall ? 0.55 : 0.22); });
  props.tv.glass.visible = !state.tela;
  props.tv.led.material.color.setHex(state.tela ? 0xff4a3a : 0x551111);
  { const c1 = props.chat, v1 = (hover && hover.p === c1) || state.digita || now - (c1.vivo || -1e9) < 9000 ? 1.3 : 0.7; if (c1.tela) c1.tela.material.color.setScalar(c1.tela.material.color.r + (v1 - c1.tela.material.color.r) * Math.min(1, dt * 6)); const t2 = props.tv; if (t2.screen) { const v2 = state.tela || (hover && hover.p === t2) ? 1 : 0.5; t2.screen.material.color.setScalar(t2.screen.material.color.r + (v2 - t2.screen.material.color.r) * Math.min(1, dt * 6)); } }
  for (const k in props) { const p = props[k], want = (hover && hover.p === p ? (p.size === MIUDO ? 1.2 : hover.part ? 1 : 1.07) : 1) * (p.size || 1); p.g.userData.grow += (want - p.g.userData.grow) * Math.min(1, dt * 14); p.g.scale.setScalar(p.g.userData.grow); }
  // Botões da mesa afundam ao apertar; o botão vermelho pulsa enquanto o programa está no ar.
  const m = props.mesa;
  for (const b of [...m.pads, m.go, m.brk]) { const u = b.userData, down = now - u.press < 160 ? 0.008 : hover && hover.part === b ? 0.003 : 0; b.position.y += (u.rest - down - b.position.y) * Math.min(1, dt * 30); }
  m.go.material.emissive.setHex(0xff2a1f); m.go.material.emissiveIntensity = show.on ? 0.5 + Math.sin(now / 300) * 0.3 : 0;
  m.go.userData.tip = show.on ? 'Encerrar o programa' : 'Começar o programa'; m.brk.userData.tip = show.brk ? 'Voltar do intervalo' : 'Intervalo comercial';
}
// Clique e mouse nos objetos. A cena fica atrás do app, então o toque é lido na página.
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
function pick(e) {
  if (!renderer || !host || (e.target.closest && e.target.closest('button, input, textarea, select, a, video, .tile, #chat, #music, #settings, #controls, [role=dialog]'))) return null;
  const r = host.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects([...Object.values(props).map((p) => p.g).filter((g) => g.visible), ...(painel ? painel.alvos : [])], true)[0];
  if (!hit) return null;
  if (painel && painel.alvos.includes(hit.object)) { const u = hit.object.userData; return { p: props[u.prop], act: u.act, part: hit.object, tip: u.prop === 'caixa' ? props.caixa.label.firstChild.textContent : u.prop === 'tv' && state.tela ? 'Ver a transmissão' : u.tip }; }
  let o = hit.object, part = null; while (o && !o.userData.name) { if (!part && o.userData.act) part = o; o = o.parent; }
  if (!o) return null;
  const p = props[o.userData.name], act = part ? part.userData.act : o.userData.act;
  return act ? { p, act, part, tip: part ? part.userData.tip : p.tip } : null;
}
function pickPosto(e) {
  if (!posto || !noSaguao || focusOn || !renderer || !host || (e.target.closest && e.target.closest('button, input, textarea, select, a, video, #chat, #music, #settings, [role=dialog]'))) return null;
  const r = host.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObject(posto.g, true)[0]; let o = hit && hit.object; while (o && !o.userData.act) o = o.parent; return o ? o.userData.act : null;
}
// A régua de comando da chamada: as minhas teclas. Vale quando está à vista; se a câmera sai de perto, a barra em HTML volta.
// O recorte da luz do sol: três vidros da janela, com a borda do caixilho macia. No programa o refletor é liso.
const luzV = new THREE.Vector3(); let cookieT = null;
function cookies() {
  if (cookieT) return cookieT; const faz = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'); fn(q); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  return (cookieT = { liso: faz((q) => { q.fillStyle = '#fff'; q.fillRect(0, 0, 512, 512); }), janela: faz((q) => {
    q.fillStyle = '#fff'; q.fillRect(0, 0, 512, 512); q.translate(256, 256); q.rotate(-0.3); const barra = (x, y, w, h, f) => { const g = w < h ? q.createLinearGradient(x, 0, x + w, 0) : q.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.35, `rgba(0,0,0,${f})`); g.addColorStop(0.65, `rgba(0,0,0,${f})`); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(x, y, w, h); };
    for (let x = -240; x <= 240; x += 48) barra(x - 6, 8, 12, 300, 1); for (const y of [8, 46, 84]) barra(-400, y, 800, 9, 1); }) });
}
const DICAS = { mute: ['Desligar o microfone', 'Ligar o microfone'], deaf: ['Parar de ouvir todo mundo', 'Voltar a ouvir'], cam: ['Ligar a câmera: ela move a sua cabeça', 'Desligar a câmera'], emo: ['Caretas', 'Fechar as caretas'], look: ['Camarim', 'Camarim'], power: ['Sair da chamada', 'Sair da chamada'], screen: ['Transmitir a sua tela', 'Parar de transmitir a tela'], appaudio: ['Transmitir o som de outro programa', 'Parar de transmitir o som'], full: ['Tela cheia', 'Sair da tela cheia'], gear: ['Voz e vídeo', 'Voz e vídeo'] };
function pickBarra(e) {
  if (!barra || !barra.g.visible || focusOn || !renderer || !host || (e.target.closest && e.target.closest('button, input, textarea, select, a, video, .tile, #chat, #music, #settings, #controls, #caretas, .placa, [role=dialog]'))) return null;
  const r = host.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObject(barra.corpo, true).find((h) => h.object.parent.userData.act); return hit ? hit.object.parent.userData.act : null;
}
const ondeBarra = (act) => { const r = host.getBoundingClientRect(); barra.teclas[act].cap.getWorldPosition(pv3).project(camera); return [r.left + (pv3.x + 1) / 2 * r.width, r.top + (1 - pv3.y) / 2 * r.height]; };
// Onde fica uma peça do painel na tela (o topo dela), para os menus abrirem de cima do instrumento certo.
function onde(k) {
  if (!host || !camera) return null; const r = host.getBoundingClientRect(); if (barra && barra.teclas[k]) { if (!barra.g.visible) return null; const [x, y] = ondeBarra(k); return { x, y: y - 26 }; }
  const p = painel && painel.g.visible && painel.pecas[k]; if (!p) return null; p.g.localToWorld(pv3.set(0, 0.115, 0.02)).project(camera); return { x: r.left + (pv3.x + 1) / 2 * r.width, y: r.top + (1 - pv3.y) / 2 * r.height };
}
function dicaBarra(act) {
  if (!barraDica) { barraDica = el('div', 'cena-dica barra-dica'); labels.append(barraDica); } if (!act) { barraDica.hidden = true; return; }
  const b = barra.teclas[act], e = b.estado || {}, r = host.getBoundingClientRect(), [x, y] = ondeBarra(act); barraDica.textContent = DICAS[act][e.off || e.on ? 1 : 0]; barraDica.hidden = false; barraDica.style.left = clamp(x - r.left, 90, r.width - 90).toFixed(0) + 'px'; barraDica.style.top = (y - r.top - 34).toFixed(0) + 'px';
}
// Na sala deitada as minhas teclas ficam embutidas no painel, três de cada lado. Quando o monitor do chat vem para a frente e
// cobre o lado esquerdo, elas se juntam de novo na régua, no canto direito.
let solto = null;
function encaixa() {
  const s = frente > 0.02; if (s === solto) return; solto = s; document.body.classList.toggle('teclas-no-painel', !s); const e = painel.g.scale.x, r = painel.regua(0.74);
  if (s) { barra.arruma('dupla'); barra.g.scale.setScalar(0.66 * e); painel.g.updateMatrixWorld(true); barra.g.position.copy(painel.g.localToWorld(pv3.set(0.56, r.y + 0.06, 0.2))); } else { barra.arruma(r.l); barra.g.scale.setScalar(0.74 * e); painel.g.updateMatrixWorld(true); barra.g.position.copy(painel.g.localToWorld(pv3.set(0, r.y, 0))); }
}
function andaBarra(now, dt) {
  if (!barra) return; const vale = state.inCall && (!state.big || barraCabe); barra.g.visible = vale; let vista = false;
  if (vale) { barra.anda(now, dt); if (painel && painel.regua) encaixa(); else barra.g.position.x = camera.aspect >= 0.8 ? frente * 0.42 : 0;      // o monitor do chat vem para a frente: a régua desliza para o lado
    if (!focusOn) { const r = host.getBoundingClientRect(), a = ondeBarra('mute'), b = ondeBarra('power'), px = Math.abs(ondeBarra('deaf')[0] - a[0]); vista = a[0] - r.left > px / 3 && b[0] - r.left < r.width - px / 2 && Math.min(a[1], b[1]) - r.top > 20 && Math.max(a[1], b[1]) - r.top < r.height - 14 && px > 24 && px < 120; } }
  if (vista) barraFora = 0; else if (!barraFora) barraFora = now; const liga = vista || (vale && now - barraFora < 500);      // meio segundo de folga: a câmera pode só estar passando
  if (document.body.classList.contains('barra-cena') !== liga) { document.body.classList.toggle('barra-cena', liga); if (!liga) dicaBarra(null); }
}
let barraSobre = null;
addEventListener('mousemove', (e) => {
  mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1;
  const h = state.inCall ? pick(e) : null;
  if ((h && h.p) !== (hover && hover.p) || (h && h.part) !== (hover && hover.part)) { if (hover) hover.p.label.classList.remove('mostra'); hover = h; if (h) { h.p.label.firstChild.textContent = h.tip; h.p.label.classList.add('mostra'); } }
  const bp = noSaguao ? pickPosto(e) : null; if (posto) posto.sobre(bp);
  const bb = state.inCall ? pickBarra(e) : null; if (bb !== barraSobre) { barraSobre = bb; if (barra) { barra.sobre(bb); if (matchMedia('(hover: hover)').matches) dicaBarra(bb); } }
  document.documentElement.style.cursor = hover || bp || bb ? 'pointer' : '';
});
addEventListener('click', (e) => { const r = state.inCall ? pickBarra(e) : null; if (r) { barra.aperta(r); if (api.onBarra) api.onBarra(r); return; } const b = pickPosto(e); if (b) { posto.aperta(b); if (api.onPosto) api.onPosto(b); return; } const h = state.inCall ? pick(e) : null; if (!h) return; if (h.part) h.part.userData.press = performance.now(); if (api.onAct) api.onAct(h.act); });

const plankMats = new Map();
function sideMat(high) { const k = 'v' + Math.round(high * 4); if (!plankMats.has(k)) { const m = parts().wood.clone(); m.map = m.map.clone(); m.map.rotation = Math.PI / 2; m.map.repeat.set(high * 0.9, 1); m.map.needsUpdate = true; plankMats.set(k, m); } return plankMats.get(k); }
function plankMat(wide) { if (studio) return parts().prancha || (parts().prancha = madeira(reflexo, [0.5, 0.35], { cor: 0xb09a8a, rug: 0.42 })); const k = Math.round(wide * 4); if (!plankMats.has(k)) { const m = parts().wood.clone(); m.map = m.map.clone(); m.map.repeat.set(wide * 0.9, 1); m.map.needsUpdate = true; plankMats.set(k, m); } return plankMats.get(k); }
let sun = null, desliza = null, bigAntes, ladosNow = false, estante = [], estanteSolta = [], moveis = [], painel = null, painelTipo = '', posto = null, pulp = null, barra = null, barraFora = 0, barraCabe = true, barraDica = null, noSaguao = false, saiuAt = -1e9, postoK = 0;
const camAntes = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, deslizaP = new THREE.Vector3(), deslizaL = new THREE.Vector3();
// ---------- arrumação ----------
// De cima para baixo: o letreiro e a viga de cima (ou a TV em close, quando há transmissão), as prateleiras
// de potes e a bancada dos objetos. O móvel só é refeito quando a arrumação muda de verdade.
const DESK = 0.47, MIUDO = 0.8, TV_BIG = 2.8, TV_W = objetos.TV.w, TV_H = objetos.TV.h;
const strip = () => parts().strip || (parts().strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.98, 0.5), toneMapped: false }));
const brass = () => parts().brass || (parts().brass = gasta(new THREE.MeshStandardMaterial({ color: 0xa67c3e, metalness: 1, roughness: 0.34, envMap: reflexo, envMapIntensity: 0.8 })));
function etiqueta(p) { if (p.et) return; const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * 0.15 / (DX * 0.94)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; p.et = { c, t, key: '', mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }) }; }
function pintaEtiqueta(p, tempo) {
  const e = p.et, H = e.c.height, nome = (p.me ? (p.name && p.name !== '?' ? p.name : 'você') : p.name || '').toUpperCase(), key = nome + '|' + tempo + '|' + fonteOk; if (e.key === key) return; e.key = key;
  const g = e.c.getContext('2d'), W = 512, F = '"Brainshow Caps", "Bebas Neue", Impact, "Arial Narrow", sans-serif', um = (txt, y, px, cor) => { g.fillStyle = cor; do { g.font = `700 ${px}px ${F}`; px -= 2; } while (g.measureText(txt).width > W - 24 && px > 18); g.fillText(txt, W / 2, y); };
  g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = '3px'; if (tempo) { um(nome, H * 0.32, H * 0.58, '#f0d9a8'); um(tempo.toUpperCase(), H * 0.78, H * 0.4, '#d09a48'); } else um(nome, H * 0.54, H * 0.74, '#f0d9a8'); e.t.needsUpdate = true;
}
let fonteOk = 0; if (document.fonts && document.fonts.load) document.fonts.load('700 50px "Brainshow Caps"').then(() => { fonteOk = 1; }).catch(() => {});
function arrange() {
  if (!renderer || !host) return;
  if (!props.chat) buildProps();
  const w = host.clientWidth || 1, h = host.clientHeight || 1;
  // Só quem está na chamada vai para o cenário principal (sofás). Quem está fora, dormindo ou só olhando o site, fica na estante.
  const ativos = order.filter((id) => { const p = people.get(id); return p && p.online; }), eu = people.get('me'), saguao = !!(eu && eu.lobby && !eu.online && !state.big), parados = order.filter((id) => people.has(id) && !ativos.includes(id)), n = Math.max(1, ativos.length);
  const ratio = Math.min(window.devicePixelRatio || 1, [1, 1.25, 1.5, 2][quality]);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  if (post) post.setSize(w, h, ratio);
  const aspect = w / h, fov = 24, tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const tvBig = aspect < 0.8 ? 1.35 : aspect >= 1.2 ? 2.3 : TV_BIG;
  const lados = state.big && aspect >= 1.2, nE = Math.ceil(n / 2), cs = nE <= 3 ? 1 : nE <= 8 ? 2 : 3, rs = Math.ceil(nE / cs), ladoW = cs * DX + 0.2, tvW = TV_W * (tvBig / TV_H) * 1.13;      // TV grande em tela deitada: ela vem para o meio e os potes se dividem pelos dois lados
  const tvBlock = state.big ? tvBig + 0.06 : 0, tvWide = state.big ? TV_W * (tvBig / TV_H) + 0.1 : 0, room = Math.min(0.12, 30 / h);
  // Com a TV em close não sobra altura para a bancada nem para o letreiro: os objetos sobem para as pontas da última prateleira.
  const tall2 = aspect < 0.8 && !state.big;             // tela em pé: os objetos se dividem em duas bancadas e o móvel pode ser mais estreito
  // O anfitrião tem lugar próprio: a ponta direita da fileira da frente, em cima do púlpito e separado dos convidados.
  const anf = !state.big && ativos.includes(state.host), vao = anf && n > 1 ? 0.2 : 0, alturaA = anf ? PULPITO + 0.07 : 0;
  const quase = !state.big && !tall2 && aspect < 1.2 && saguao, deskH = state.big ? 0 : tall2 ? (saguao ? 1.44 : 1.5) : quase ? 0.95 : 0.36,      // o painel de comando na frente do balcão; em pé, sobram embaixo dele as pílulas de entrar ou a régua
    rowWide = (c) => (state.big ? c * DX + (aspect < 0.8 ? 1.5 : 2.2) : Math.max(c * DX + 0.5 + (anf ? vao + 0.12 : 0), tall2 ? 1.68 : 2.05));
  const headH = (wd) => (state.big ? 0 : 0.16 + alturaA + 0.3 * Math.min(1, wd / 2.6));
  // Entre uma prateleira e a de baixo precisa caber a plaquinha com os botões: o vão é medido em pixels,
  // então depende do tamanho final dos potes. Três passadas bastam.
  let cols = 1, best = 1e9, gap = 0.14, rowH = DY, total = 1;
  for (let pass = 0; pass < 3; pass++) {
    rowH = DY + gap; cols = 1; best = 1e9;
    if (lados) { const wide = tvW + 2 * ladoW + 0.36, tall = Math.max(tvBig + 0.16, rs * rowH + 0.12) + DESK + 0.07; best = Math.max(tall / 2 / (1 - room), (wide + 0.5) / 2 / aspect); cols = cs; total = tall; }
    else for (let c = 1; c <= Math.min(n, 8); c++) {         // a grade que deixa os potes maiores
      const r = Math.ceil(n / c), wide = Math.max(rowWide(c), tvWide), tall = tvBlock + headH(rowWide(c)) + r * rowH + deskH + 0.07;
      const need = Math.max(tall / 2 / (1 - room), (wide + (parados.length && aspect >= 1.2 && !state.big ? 1.1 : 0.5)) / 2 / aspect);      // folga: o que está na frente da bancada aparece maior
      if (need < best - 1e-6) { best = need; cols = c; total = tall; }
    }
    gap = state.big ? 78 * (2 * best * 1.04 / h) : 0.05;
  }
  const rows = lados ? rs : Math.ceil(n / cols), wideRow = lados ? tvW + 2 * ladoW + 0.36 : rowWide(cols), head = headH(wideRow);
  if (ativos.includes(state.host)) { ativos.splice(ativos.indexOf(state.host), 1); ativos.splice(lados ? n - 1 : Math.min(cols, n) - 1, 0, state.host); }
  camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix();
  const dist = best / tan * 1.04, drop = room * dist * tan;
  wide.pos.set(0, 0.03 - drop, dist); wide.look.set(0, -drop, 0);
  const sig = [w, h, cols, rows, state.big, lados, saguao, tall2, wideRow.toFixed(3), total.toFixed(3), ativos.join(','), parados.length, anf && state.host].join('|'), changed = sig !== layoutSig;
  if (changed) shot = null;
  const modoAgora = state.big ? 'tv' : 'sala', virou = bigAntes !== undefined && bigAntes !== modoAgora && camera && props.tv && !directing(); bigAntes = modoAgora;
  if (virou) { desliza = { t0: performance.now(), cam: camAntes.pos.clone(), look: camAntes.look.clone(), tv: props.tv.g.position.clone(), tvS: props.tv.g.scale.x }; if (host) host.classList.add('deslizando'); }
  camAntes.pos.copy(wide.pos); camAntes.look.copy(wide.look);
  if (changed || !directing()) { camera.position.copy(wide.pos); camera.lookAt(wide.look); camera.updateMatrixWorld(); }
  let top = total / 2 - 0.07;
  top -= head;
  ladosNow = lados;
  const tvPe = -total / 2 + DESK + 0.1, tvMeio = tvPe + tvBig / 2;
  if (!pulp) { pulp = pulpito(reflexo); scene.add(pulp.g); } pulp.g.visible = anf;
  for (const q of people.values()) q.vai = null;
  ativos.forEach((id, i) => {
    const p = people.get(id); if (!p) return;
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, c = i - r * cols;
    const trono = anf && id === state.host; p.x = (c - (inRow - 1) / 2) * DX + (vao && r === 0 ? (trono ? vao / 2 : -vao / 2) : 0); p.y = top - r * rowH - 0.2 + (trono ? PULPITO : 0);
    if (trono) pulp.g.position.set(p.x, top - r * rowH - 0.585, 0);
    if (lados) { const esq = i < nE, j = esq ? i : i - nE, m = esq ? nE : n - nE, rr = Math.floor(j / cs), nr = Math.ceil(m / cs), na = rr === nr - 1 ? m - rr * cs : cs, cc = j - rr * cs; p.x = (esq ? -1 : 1) * (tvW / 2 + 0.18 + ladoW / 2) + (cc - (na - 1) / 2) * DX; p.y = tvMeio + 0.1 + ((nr - 1) / 2 - rr) * rowH; }
    p.vai = [p.x, p.y, 0, 1];
  });
  const piso = lados ? tvPe : top - (rows - 1) * rowH - 0.585;      // o tampo do balcão
  const deskY = lados ? -total / 2 + 0.19 : state.big ? top - (rows - 1) * rowH - 0.5825 : piso - 0.35, deskY2 = piso - 0.98;
  const edge = wideRow / 2, beamY = top + 0.085 + alturaA;
  if (changed) {
    layoutSig = sig; for (const p of people.values()) p.side = undefined;
    for (const s of shelves) { s.removeFromParent(); if (s.geometry) s.geometry.dispose(); }
    for (const s of estanteSolta) s.removeFromParent(); estanteSolta = []; 
    for (const s of moveis) { s.removeFromParent(); s.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); } moveis = [];
    shelves = [];
    const put = (geo, mat, x, y, z, shadow) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow) m.castShadow = m.receiveShadow = true; scene.add(m); shelves.push(m); return m; };
    const lit = (y, wd) => { put(new THREE.BoxGeometry(wd - 0.16, 0.007, 0.016), strip(), 0, y, 0.215); put(new RoundedBoxGeometry(wd - 0.12, 0.012, 0.03, 1, 0.003), parts().post, 0, y + 0.006, 0.215); };
    // prateleiras de madeira com filete de latão na frente e uma fita de luz por baixo, iluminando a fileira seguinte
    if (lados) {
      for (const s of [-1, 1]) { const m = s < 0 ? nE : n - nE, nr = Math.ceil(m / cs), cx = s * (tvW / 2 + 0.18 + ladoW / 2); for (let r = 0; r < nr; r++) { const y = tvMeio + 0.1 + ((nr - 1) / 2 - r) * rowH - 0.4025; put(new RoundedBoxGeometry(ladoW, 0.04, 0.54, 2, 0.008), plankMat(ladoW), cx, y, 0, true); put(new RoundedBoxGeometry(ladoW, 0.01, 0.008, 1, 0.003), brass(), cx, y + 0.012, 0.272); for (const e of [-1, 1]) put(new RoundedBoxGeometry(0.022, 0.022, 0.5, 1, 0.004), parts().post, cx + e * (ladoW / 2 - 0.011), y - 0.03, 0); }
        if (m) put(new RoundedBoxGeometry(0.03, total - 0.2, 0.03, 1, 0.006), parts().post, s * (tvW / 2 + 0.09), deskY - 0.12 + (total - 0.2) / 2, -0.265, true); }
      { const b = balcao(wideRow, reflexo, 0.9); b.userData.meia = wideRow / 2 + 0.04; b.position.set(0, tvPe, 0); scene.add(b); moveis.push(b); }
    }
    else if (!state.big) for (let r = 0; r < rows; r++) {      // a última fileira fica no balcão; as de cima, em degraus atrás dele
      const y = top - r * rowH - 0.585, ultima = r === rows - 1, nr = ultima ? n - r * cols : cols, lb = ultima ? wideRow : nr * DX + 0.26 + (r === 0 && anf ? vao + 0.2 : 0), b = balcao(lb, reflexo, ultima ? (tall2 ? 3.4 : 1.7) : 0); b.userData.meia = lb / 2 + 0.04;
      b.position.set(0, y, 0); scene.add(b); moveis.push(b);
      if (!ultima) for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.012, 0.012, rowH, 14), brass(), s * (lb / 2 - 0.02), y - rowH / 2 - 0.03, -0.3, true);
    }
    else for (let r = 0; r < rows; r++) {
      const y = top - r * rowH - 0.6025;
      put(new RoundedBoxGeometry(wideRow, 0.04, 0.54, 2, 0.008), plankMat(wideRow), 0, y, 0, true);
      put(new RoundedBoxGeometry(wideRow, 0.01, 0.008, 1, 0.003), brass(), 0, y + 0.012, 0.272);
      if (r < rows - 1 || !state.big) lit(y - 0.026, wideRow);
    }
    // estrutura de aço escuro: quatro montantes, travessas na altura de cada prateleira e, em cima, a testeira onde fica o analisador de espectro
    const bottom = (lados ? deskY : state.big ? top - (rows - 1) * rowH - 0.6 : tall2 ? deskY2 : deskY) - 0.12, topY = state.big ? top + 0.06 : beamY + 0.045, high = topY - bottom;
    if (state.big) for (const sx of [-1, 1]) {
      for (const z of [-0.265, 0.265]) put(new RoundedBoxGeometry(0.03, high, 0.03, 1, 0.006), parts().post, sx * (edge + 0.015), bottom + high / 2, z, true);
      for (let r = 0; r <= (lados ? 0 : rows); r++) put(new THREE.BoxGeometry(0.02, 0.02, 0.53), parts().post, sx * (edge + 0.015), r === 0 ? topY - 0.014 : top - (r - 1) * rowH - 0.6025, 0);
    }
    if (sun) { const c = sun.shadow.camera, half = Math.max(wideRow, tvWide) / 2 + 0.6; c.left = -half; c.right = half; c.top = total / 2 + 0.7; c.bottom = -total / 2 - 0.7; c.near = 0.1; c.far = 16; c.updateProjectionMatrix(); }
  }
  // letreiro, plantas e poeira no ar acompanham o tamanho do móvel
  if (neon) { const s = Math.min(0.82, wideRow / 2.6); neon.group.visible = !state.big; neon.group.scale.setScalar(s); neon.group.position.set(0, beamY + 0.075 + 0.2 * s, 0.03); neon.prende((0.02 - 0.075) / s - 0.2, (-0.88 - 0.03) / s); }
  if (motes) motes.u.uBox.value.set(edge + 0.7, total / 2 + 0.1, 1.3);
  // lâmpadas pendentes nas laterais, quando sobra espaço ao lado do móvel
  const visHalf = (dist - 0.4) * tan * aspect, slack = visHalf - (edge + 0.12);
  lamps.forEach((l, i) => { l.group.visible = !state.big && slack > 0.16; l.group.position.set((i ? 1 : -1) * (edge + 0.14 + slack * (i ? 0.3 : 0.62)), top + 0.02 - i * 0.1, 0.4); });
  // Estante de quem não está na chamada: ao fundo, ao lado, em tela deitada; numa fileira no alto, em tela em pé. Com a TV
  // grande ela some. Cada pote tem uma testeira na prateleira com o nome e há quanto tempo a pessoa saiu. Eu fico embaixo de
  // todos, perto das pílulas de entrar; depois de mim têm prioridade os que estão no site e os que saíram há menos tempo.
  for (const s of estante) { scene.remove(s); s.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); } estante = [];
  const deitada = aspect >= 1.2 && slack > 0.2, peso = (id) => { const p = people.get(id); return p.me ? 2 : p.lobby ? 1 : 0; }, naEstante = parados.slice().sort((a, b) => peso(b) - peso(a)).slice(0, deitada ? 8 : 5), mE = state.big ? 0 : naEstante.length;
  const PASSO = 0.87, TEST = 0.15, y0 = top + (aspect >= 1.2 && slack > 0.2 ? 0.27 : 0.13), livre = y0 - (piso + (saguao ? 0.37 : 0.15)), sofaM = (Math.min(n, cols) * DX) / 2 + 0.3, vaoX = visHalf + 0.06 - sofaM - (anf ? vao / 2 : 0), larga = deitada && saguao ? 0.79 : 0; let cE = 1, sE = 0.1, yPe = y0;
  if (deitada) for (let q = 1; q <= (larga ? 4 : mE > 6 ? 3 : 2); q++) { const s = Math.min(0.64, ((larga || Math.min(vaoX, 0.95)) - 0.06) / (q * DX), livre / Math.ceil(Math.max(1, mE) / q) / PASSO); if (s > sE + 1e-4) { sE = s; cE = q; } } else sE = Math.min(0.54, (wideRow - 0.1) / Math.max(1, mE) / DX);
  const xE = -(visHalf + (larga ? -0.02 : 0.03)) + Math.max(larga, cE * DX * sE + 0.05) / 2;
  for (const id of parados) { const p = people.get(id); if (state.big || !naEstante.includes(id)) { p.x = 0; p.y = 99; } }
  if (mE) {
    const pe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); estante.push(m); return m; }, lista = deitada ? naEstante.slice().reverse() : naEstante, nL = deitada ? Math.ceil(mE / cE) : 1, col = deitada ? cE : mE, lw = Math.max(larga, col * DX * sE + 0.05), x0 = deitada ? xE : 0, vaoE = larga ? Math.min(DX * sE * 1.35, (lw - 0.05) / col) : DX * sE, folga = nL * col - mE;
    lista.forEach((id, i) => { const p = people.get(id), k = deitada ? i + folga : i, l = Math.floor(k / col), nesta = deitada && l === 0 ? col - folga : col, cc = deitada && l === 0 ? i : k % col, pisoY = deitada ? y0 - (l * PASSO + 0.68) * sE : beamY + 0.2; p.x = x0 + (cc - (nesta - 1) / 2) * vaoE; p.y = pisoY + 0.385 * sE; p.vai = [p.x, p.y, -0.2, sE];
      etiqueta(p); pe(new THREE.PlaneGeometry(DX * sE * 0.94, TEST * sE), p.et.mat, p.x, pisoY - 0.008 - TEST * sE / 2, -0.0418).castShadow = false; });
    const laca = parts().lacaPreta || (parts().lacaPreta = gasta(new THREE.MeshPhysicalMaterial({ color: 0x140d09, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.08, envMap: reflexo, envMapIntensity: 0.55 }), 0.7)), lamp = parts().fitaQuente || (parts().fitaQuente = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.82, 0.36), toneMapped: false }));
    for (let l = 0; l < nL; l++) {
      const pisoY = deitada ? y0 - (l * PASSO + 0.68) * sE : beamY + 0.2, ht = TEST * sE; pe(new RoundedBoxGeometry(lw, 0.016, 0.31, 2, 0.005), plankMat(1), x0, pisoY - 0.008, -0.2); pe(new RoundedBoxGeometry(lw + 0.012, ht + 0.008, 0.014, 3, 0.005), laca, x0, pisoY - 0.008 - ht / 2, -0.05);
      for (const y of [pisoY - 0.003, pisoY - 0.013 - ht]) pe(new RoundedBoxGeometry(lw + 0.018, 0.0065, 0.02, 3, 0.003), brass(), x0, y, -0.048); yPe = pisoY - 0.016 - ht;
    }
    if (deitada) {      // móvel inteiro: as colunas descem até um armário, que vai até o chão
      const alto = y0 + 0.05, yArm = Math.min(piso - 0.02, yPe - 0.06), yChao = -drop - dist * tan * 1.3; for (const s of [-1, 1]) for (const z of [-0.34, -0.052]) { const x = x0 + s * (lw / 2 + 0.006); pe(new THREE.CylinderGeometry(0.0072, 0.0072, alto - yArm, 18), brass(), x, (alto + yArm) / 2, z); pe(new THREE.SphereGeometry(0.0115, 18, 12), brass(), x, alto + 0.02, z); pe(new THREE.CylinderGeometry(0.0125, 0.0145, 0.018, 20), brass(), x, yArm + 0.012, z); }
      { const a = armario(lw + 0.03, Math.max(0.2, yArm - yChao), reflexo); a.position.set(x0, yArm, -0.196); scene.add(a); estante.push(a); }
      pe(new RoundedBoxGeometry(lw + 0.03, 0.016, 0.32, 2, 0.006), laca, x0, alto, -0.196); pe(new RoundedBoxGeometry(lw + 0.038, 0.007, 0.022, 3, 0.003), brass(), x0, alto + 0.0085, -0.045); pe(new THREE.BoxGeometry(lw - 0.05, 0.004, 0.012), lamp, x0, alto - 0.0105, -0.07).castShadow = false;
    } else for (const s of [-1, 1]) { pe(new THREE.CylinderGeometry(0.0062, 0.0062, 1.4, 16), brass(), x0 + s * (lw / 2 - 0.02), beamY + 0.9, -0.2); pe(new THREE.SphereGeometry(0.0125, 18, 12), brass(), x0 + s * (lw / 2 - 0.02), beamY + 0.204, -0.2); }      // em pé, pendurada do teto
  }
  if (neon && mE && !deitada && !state.big) neon.group.visible = false;
  if (saguao !== noSaguao) { noSaguao = saguao; saiuAt = saguao ? -1e9 : performance.now(); }
  // O painel de comando: um para a sala deitada, um mais alto para a tela em pé e um baixo para quando a TV toma o meio.
  { const tipo = state.big ? (lados ? 'tv' : '') : tall2 ? 'retrato' : 'sala';
    if (tipo !== painelTipo) { if (painel) { scene.remove(painel.g); painel.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); painel = null; } painelTipo = tipo; if (tipo) { painel = criaPainel(reflexo, (T.sons ? T.sons.lista : []).slice(0, 10), { retrato: tipo === 'retrato', regua: tipo === 'sala' }); painel.usaTv(props.tv.idle.t); veste(painel.g, reflexo); afina(painel.g, quality); scene.add(painel.g); } }
    if (painel) { painel.g.position.set(0, piso - (lados ? 0.055 : 0.03), 0.27); painel.g.rotation.x = tall2 ? -0.16 : -0.3; painel.g.scale.setScalar(lados ? 1.32 : tipo === 'sala' ? 0.86 * (saguao ? 1 : clamp((piso + drop + dist * tan) * 0.8 / 0.46, 1, Math.max(1, Math.min(1.35, wideRow / 2.05)))) : 1); painel.g.updateMatrixWorld(true); } }
  if (barra) {      // encaixada no pé do painel; com a tela no meio, em pé entre os pés da TV; no celular, pendurada embaixo do painel ou, com a TV, presa na parede embaixo dela
    const placa = lados ? 'linha' : 'dupla', md = barra.medida(placa), porPx = 2 * dist * tan / h; barraCabe = lados || aspect < 0.8; let k = 1;
    if (lados) k = clamp(44 * porPx / 0.148, 0.6, Math.min(1.1, tvW * 0.72 / md.L)); else if (aspect < 0.8) k = Math.min(50 * porPx / 0.148, (w - (state.big ? 52 : 20)) * porPx / md.L);
    barra.g.scale.setScalar(k); barra.g.rotation.x = 0; barra.arruma(placa); barra.prende(0);
    if (lados) barra.g.position.set(0, tvPe + md.A * k / 2 + 0.004, 0.22); else if (state.big) barra.g.position.set(0, wide.look.y - (h / 2 - 67) * porPx, 0); else if (tall2) { barra.prende(0.1); barra.g.position.set(0, deskY2 - 0.04 - (0.1 + md.A / 2) * k, 0.34); } else barra.g.rotation.x = painel.g.rotation.x;
    solto = null;
  }
  if (posto && !state.big) {
    if (saguao) { const k = tall2 ? 1.45 : deitada ? 0.92 : 1.1, meia = 0.415 * k, xp = deitada ? xE : 0; posto.g.position.set(xp, deitada ? yPe : tall2 ? deskY2 - 0.03 : piso - 0.66, deitada ? -0.012 : 0.46); posto.console.scale.setScalar(k); }      // penduradas: na estante, ou embaixo da mesa
  }
  { const agora = performance.now(); let livreEm = agora; for (const q of people.values()) if (q.mv && q.mv.braco) livreEm = Math.max(livreEm, q.mv.t0 + q.mv.dur + 150);      // o braço é um só: quem chega espera a vez
    for (const q of people.values()) { const v = q.vai; q.jar.visible = !!v; if (!v) { q.posto = null; q.mv = null; continue; }
      if (!q.posto) { q.jar.position.set(v[0], v[1], v[2]); q.jar.scale.setScalar(v[3]); q.posto = v; continue; }
      const o = q.mv ? q.mv.para : q.posto; if (Math.abs(o[0] - v[0]) + Math.abs(o[1] - v[1]) + Math.abs(o[3] - v[3]) < 1e-3) { q.posto = v; continue; }
      const braco = (q.posto[3] < 0.9) !== (v[3] < 0.9) && agora - startedAt > 3000;      // mudou de lugar entre a estante e o sofá: o braço mecânico leva
      const t0 = braco ? livreEm : agora; if (braco) livreEm += 2950;
      q.mv = { t0, dur: braco ? 2800 : 700, de: [q.jar.position.x, q.jar.position.y, q.jar.position.z, q.jar.scale.x], para: v, braco }; q.posto = v; } }
  if (studio) { studio.layout({ saguao: !!saguao, retrato: !deitada, trilho: !deitada && mE ? 1.02 : 0.62, estante: mE > 0 && deitada, edge, top, beamY, chao: state.big ? top - (rows - 1) * rowH - 0.6025 : piso + 0.27, bottom: (lados ? deskY : state.big ? top - (rows - 1) * rowH - 0.6 : tall2 ? deskY2 : piso - 0.6) - 0.12, slack, dist, big: state.big, wideRow }); for (const l of lamps) l.group.visible = false; }
  const place = (k, x, y, size) => { const p = props[k]; p.g.userData.bx = x; p.g.userData.bz = state.big && !lados && k !== 'tv' ? 0 : 0.05; p.size = size; p.baseY = y; p.g.userData.grow = size; p.g.position.set(x, y, state.big && !lados && k !== 'tv' ? 0 : 0.05); };
  // Com o painel, os objetos antigos só existem de passagem: o monitor do chat vem para a frente quando escrevo e a TV cresce
  // para o meio. Eles ficam guardados atrás do instrumento correspondente, e as dicas usam a posição deles.
  if (painel) {
    for (const [k, peca] of Object.entries(painel.pecas)) { peca.g.localToWorld(pv3.set(0, -0.15, 0)); place(k, pv3.x, pv3.y, 0.3); }
    painel.dial.localToWorld(pv3.set(0, -0.2, 0)); place('mesa', pv3.x, pv3.y, 0.3); place('clock', pv3.x, pv3.y, 0.3);
    const guarda = (k, malha, larg, x0, y0, z0) => { const s = larg / x0, p = props[k]; malha.getWorldPosition(pv3); place(k, pv3.x, pv3.y - y0 * s, s); p.g.userData.bz = p.g.position.z = pv3.z - z0 * s - 0.02; };
    guarda('chat', painel.pecas.chat.g, 0.28 * painel.pecas.chat.e * painel.g.scale.x, 0.398, 0.172, 0.1); if (!lados) guarda('tv', painel.tela, painel.telaW * 2 * painel.pecas.tv.e, objetos.TV.sw, 0.1785, 0.1062); else place('tv', 0, tvPe, tvBig / TV_H);
  }
  else {
    place('chat', -edge + 0.27, deskY, MIUDO); place('radio', edge - 0.4, deskY, MIUDO); place('clock', state.big ? edge - 0.7 : edge - 0.775, deskY, MIUDO); place('caixa', state.big ? edge - 1.02 : edge - 1.075, deskY, MIUDO);      // longe da trepadeira
    place('mesa', state.big ? -edge + 0.78 : -edge + 1.275, deskY, MIUDO);
    if (state.big) place('tv', 0, -total / 2 + 0.05, tvBig / TV_H); else place('tv', -edge + 0.78, deskY, MIUDO);
  }
  props.tv.g.scale.setScalar(props.tv.size); props.tv.stand.visible = ladosNow; if (props.radio.ant) props.radio.ant.visible = state.big; for (const k of ['clock', 'radio', 'mesa', 'caixa']) props[k].g.visible = !painel; props.clock.label.style.display = painel ? 'none' : ''; props.tv.hang.visible = state.big && !lados;
  if (state.big && !lados) { const sz = props.tv.size, len = Math.max(0.01, top - (rows - 1) * rowH - 0.62 - (props.tv.g.position.y + 0.3 * sz)) / sz; for (const r of props.tv.hang.children) if (r.userData.haste) { r.scale.y = len; r.position.y = 0.3 + len / 2; } }
  if (palco.on || frente > 0) emCena(performance.now(), 0);
  project();
}
// Onde cada plaquinha e a tela da TV caem na janela, com a câmera como está agora.
const pv3 = new THREE.Vector3();
function project() {
  if (!host || !camera) return;
  const w = host.clientWidth || 1, h = host.clientHeight || 1;
  camera.updateMatrixWorld();
  const px = (x, y, z) => { pv3.set(x, y, z).project(camera); return [(pv3.x + 1) / 2 * w, (1 - pv3.y) / 2 * h]; };
  const pitch = Math.abs(px(DX, 0, 0.2)[0] - px(0, 0, 0.2)[0]), font = clamp(pitch / 9.2, 8.5, 15).toFixed(1) + 'px';      // as plaquinhas encolhem quando os potes ficam juntos
  if (font !== labels.style.fontSize) labels.style.fontSize = font;
  for (const p of people.values()) {
    if (p.x === undefined) continue;
    const [lx, ly] = px(p.x, p.y - 0.4, 0.2);
    p.label.style.left = (p.me ? clamp(lx, Math.min(150, w / 2), Math.max(w - 150, w / 2)) : lx).toFixed(1) + 'px';      // meus botões não podem sair da tela
    p.label.style.top = ly.toFixed(1) + 'px';
    if (!p.online && p.vai && !p.me) { const s = p.vai[3], a = px(p.x - DX * s * 0.46, p.y + 0.24 * s, -0.05), b = px(p.x + DX * s * 0.46, p.y - 0.4 * s, -0.05); p.label.style.left = ((a[0] + b[0]) / 2).toFixed(1) + 'px'; p.label.style.top = a[1].toFixed(1) + 'px'; p.label.style.width = (b[0] - a[0]).toFixed(0) + 'px'; p.label.style.height = (b[1] - a[1]).toFixed(0) + 'px'; } else if (p.label.style.width) p.label.style.width = p.label.style.height = '';
    if (p.me && slot.parentNode === p.label) {              // com a TV em close, os meus botões vão para a esquerda, fora da imagem
      const lado = state.big && !ladosNow && w > h * 1.2; if (lado) { slot.style.position = 'absolute'; slot.style.left = (16 - parseFloat(p.label.style.left) + p.label.offsetWidth / 2).toFixed(1) + 'px'; slot.style.top = (h / 2 - 135 - ly).toFixed(1) + 'px'; } else if (slot.style.position) slot.style.cssText = ''; slot.classList.toggle('coluna', lado);
    }
  }
  for (const k in props) { const p = props[k], [lx, ly] = px(p.g.position.x, p.baseY - 0.03, 0.4); p.label.style.left = lx.toFixed(1) + 'px'; p.label.style.top = ly.toFixed(1) + 'px'; }
  baloes(px);
  telas();
}
function retangulo(g, malha, w2, h2) {
  const w = host.clientWidth || 1, h = host.clientHeight || 1, b0 = host.getBoundingClientRect(); g.updateMatrixWorld(true); camera.updateMatrixWorld();
  const c = (sx, sy) => { pv3.set(sx * w2, sy * h2, 0).applyMatrix4(malha.matrixWorld).project(camera); return [(pv3.x + 1) / 2 * w, (1 - pv3.y) / 2 * h]; }, a = c(-1, 1), b = c(1, -1);
  return { left: b0.left + a[0], top: b0.top + a[1], width: b[0] - a[0], height: b[1] - a[1] };
}
function telas() {
  if (!props.tv) return;
  tvRect = painel && !state.big && !desliza && !palco.on ? retangulo(painel.g, painel.tela, painel.telaW, painel.telaH) : retangulo(props.tv.g, props.tv.screen, objetos.TV.sw / 2, objetos.TV.sh / 2); if (state.digita || frente > 0) termRect = retangulo(props.chat.g, props.chat.tela, 0.199, 0.092);
  for (const p of people.values()) { let tapa = false; if (state.digita && termRect) { const b = p.label.getBoundingClientRect(), r = termRect, m = r.width * 0.09; tapa = b.width > 0 && b.right > r.left - m && b.left < r.left + r.width + m && b.bottom > r.top - m && b.top < r.top + r.height + r.width * 0.3; const s = p.label.querySelector('.cena-slot'); if (s && s.offsetWidth) { const q = s.getBoundingClientRect(); tapa = tapa || (q.right > r.left - m && q.left < r.left + r.width + m && q.bottom > r.top - m && q.top < r.top + r.height + r.width * 0.3); } } p.label.classList.toggle('tapada', tapa); }
  if (api.onLayout) api.onLayout();
}
// Balões: o que a pessoa escreveu aparece em cima do pote dela por alguns segundos.
function baloes(px) {
  const now = performance.now();
  for (const p of people.values()) { const b = p.balao; if (!b) continue; if (now > b.ate) { b.el.classList.add('sai'); if (now > b.ate + 400) { b.el.remove(); p.balao = null; } } const [x, y] = px(p.x, p.y + 0.17, 0.1); b.el.style.left = x.toFixed(1) + 'px'; b.el.style.top = y.toFixed(1) + 'px'; }
}
function balao(quem, texto) {
  let p = null; for (const o of people.values()) if (quem === null ? o.me : o.online && !o.me && (o.id === quem || (o.name || '').toLowerCase() === String(quem).toLowerCase())) p = o;
  if (!p || !labels || state.big || directing()) return false;
  if (p.balao) p.balao.el.remove(); const e = el('div', 'cena-balao'), s = el('span'); s.textContent = texto.length > 140 ? texto.slice(0, 138) + '…' : texto; e.append(s); labels.append(e); p.balao = { el: e, ate: performance.now() + 4500 + Math.min(6000, texto.length * 55) }; olhem(p, 0.65, 1700); project(); return true;
}

// ---------- programa: o diretor de cortes ----------
// Com o programa no ar, a câmera deixa de ser fixa: close em quem fala, reação de quem ouve, plano aberto,
// outro ângulo. Corte seco entre um plano e outro; dentro do plano, a câmera só se aproxima devagar.
const wide = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
let shot = null, lastFloor = null, floorSince = 0, lastSpeaker = null;
const directing = () => show.on && !show.brk && !state.big && !!camera;
function setShow(patch) {
  if (patch.on === false || patch.brk) intro = null;
  const was = directing(), wasOn = show.on, vez = show.vez; Object.assign(show, patch); paintSign(); if (caos) caos.liga(!!show.caos && show.on); document.body.classList.toggle('caos', !!show.caos && show.on);
  if (show.vez && show.vez !== vez && directing() && !palco.on && !intro) { const q = people.get(show.vez); if (q && q.online) { cut('medio', q, null, performance.now(), 7000, { move: 'push' }); shot.speaker = q; lastSpeaker = q; } }
  if (show.on && !wasOn) opening = true;                 // o programa começa com a câmera descendo do letreiro
  if (was !== directing()) { shot = null; if (!directing() && camera) { camera.position.copy(wide.pos); camera.lookAt(wide.look); if (api.onShot) api.onShot('fora', '', false); arrange(); } }
}
// Regras tiradas de como se dirige programa de entrevista e podcast com várias câmeras:
//  - poucas posições de câmera por pessoa, e cada pessoa sempre filmada do mesmo lado, o de dentro;
//  - a câmera fica em quem fala; não corta para quem só soltou um "aham";
//  - nenhum plano dura menos que alguns segundos; fala longa segura o plano e só de vez em quando abre uma reação;
//  - muita gente falando junto ou troca rápida: plano aberto;
//  - na mesma pessoa, só troca de plano mudando bem o tamanho do quadro.
// Por cima disso, o que dá cara de programa: a abertura que desce do letreiro, movimentos de câmera diferentes
// (aproximar, deslizar, contornar), planos especiais de vez em quando e reações aos efeitos da mesa de som.
const PACE = { take: 1500, min: 4000, hold: [9000, 15000], react: [3000, 4200], wideHold: [6000, 9000], tour: [6000, 9000] };
// tamanho do quadro (meia altura, em metros), ângulo de lado e altura da câmera de cada tipo de plano
const TAKES = {
  close: { half: 0.21, ang: 0.3, lift: 0.03 }, medio: { half: 0.33, ang: 0.2, lift: 0.03 }, reacao: { half: 0.31, ang: 0.24, lift: 0.03 },
  heroi: { half: 0.27, ang: 0.16, lift: -0.17, up: 0.03 },         // de baixo para cima: quem fala fica imponente
  perfil: { half: 0.23, ang: 0.8, lift: 0.02 },                    // quase de lado
  olhos: { half: 0.09, ang: 0.1, lift: 0, up: -0.058 },             // só os olhos
  alto: { half: 0.34, ang: 0.14, lift: 0.2, up: -0.03 },           // de cima para baixo: quem errou encolhe
};
const between = ([a, b]) => a + Math.random() * (b - a);
let swaps = [], overlap = 0, opening = false, shakeUntil = 0, shakeAmp = 0;
const flash = new THREE.Vector4(0, 0, 0, 0), camV = new THREE.Vector3(), lookT = new THREE.Vector3();
// ---------- programa com transmissão ----------
// A TV da bancada some e a imagem vira um quadro plano, sem moldura, que divide a tela com as cabeças. O objeto 3D,
// invisível, continua dizendo onde o quadro fica.
//   conteudo: a tela toma o quadro · comenta: tela grande e quem fala ao lado · canto: a pessoa em cheio, a tela pequena
//   mesa: tela em cima e todo mundo embaixo, para quando a conversa esquenta
const palco = { on: false, mode: 'conteudo', since: 0, cx: 0.5, cy: 0.5, h: 0.2, ox: 0, oy: 0, k: 0.1 };
function quadro(mode) {               // centro e altura da imagem e a área livre das pessoas, em frações do quadro
  const a = camera.aspect, W2H = 16 / 9, H = (larg, alt) => Math.min(alt, larg * a / W2H), my = 0.028, mx = my / a;
  if (a < 1) {
    const h = H(1, 0.56), hc = H(0.52, 0.3), t = 0.066;
    if (mode === 'conteudo') return { cx: 0.5, cy: 0.42, h, r: { cx: 0.5, cy: 0.82, w: 1, h: 0.34 } };
    if (mode === 'canto') return { cx: 0.29, cy: t + hc / 2, h: hc, r: { cx: 0.5, cy: 0.6, w: 1, h: 0.78 } };
    const fim = t + h; return { cx: 0.5, cy: t + h / 2, h, r: { cx: 0.5, cy: (1 + fim) / 2, w: 1, h: 1 - fim } };
  }
  if (mode === 'conteudo') return { cx: 0.5, cy: 0.5, h: H(1, 1), r: { cx: 0.5, cy: 0.5, w: 1, h: 1 } };
  if (mode === 'canto') { const h = H(0.32, 0.38), w = h * W2H / a; return { cx: mx + w / 2, cy: my + h / 2, h, r: { cx: 0.62, cy: 0.5, w: 0.6, h: 1 } }; }
  if (mode === 'mesa') { const h = H(0.7, 0.6), fim = my + h; return { cx: 0.5, cy: my + h / 2, h, r: { cx: 0.5, cy: (1 + fim) / 2, w: 1, h: 1 - fim } }; }
  const h = H(0.69, 0.94), w = h * W2H / a, fim = mx + w; return { cx: mx + w / 2, cy: 0.5, h, r: { cx: (1 + fim) / 2, cy: 0.5, w: 1 - fim, h: 1 } };
}
const area = () => (palco.on ? quadro(palco.mode).r : { cx: 0.5, cy: 0.5, w: 1, h: 1 });
function vai(mode, now) { if (palco.mode === mode && palco.on) return; palco.mode = mode; palco.since = now; if (api.onPalco) api.onPalco(mode); }
function sairPalco() { if (!palco.on) return; palco.on = false; if (camera) camera.clearViewOffset(); if (props.tv) { props.tv.g.quaternion.identity(); props.tv.g.visible = true; } shot = null; if (api.onPalco) api.onPalco(''); arrange(); }
const comTela = () => state.palco && show.on && !show.brk && !intro;
// ---------- abertura de late night ----------
// Os cortes seguem a música (sons/vinheta.mp3): virada no letreiro, tema apresentando as pessoas, breque passeando pela
// prateleira, acorde final com todo mundo. Tempos em ms, medidos na partitura.
const MARCA = { tema: 1304, breque: 6521, golpes: [6848, 7065, 7391], final: 7826, pa: 9783, fim: 11000 };
let intro = null, geralLado = 1;
function abre() { const l = [...people.values()].filter((p) => p.online); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } { const h = l.findIndex((p) => p.id === show.host); if (h > 0) l.unshift(l.splice(h, 1)[0]); } intro = { at: performance.now(), l: l.slice(0, 4), fase: '', luz: 0 }; shot = null; }
function dirigeAbertura(now) {
  const e = now - intro.at; if (e > MARCA.fim || !intro.l.length) { intro = null; cut('aberto', null, null, now, 2600); shot.speaker = null; return false; }
  const n = intro.l.length, i = Math.min(n - 1, Math.floor((e - MARCA.tema) / ((MARCA.breque - MARCA.tema) / n))), fase = e < MARCA.tema ? 'letreiro' : e < MARCA.breque ? 'p' + i : e < MARCA.final ? 'breque' : 'final';
  if (fase !== intro.fase) {
    intro.fase = fase;
    if (fase === 'letreiro') { cut('abertura', null, null, now, 5200); opening = false; }
    else if (fase === 'breque') cut('passeio', null, null, now, MARCA.final - MARCA.breque + 200);
    else if (fase === 'final') { cut('aberto', null, null, now, 9000); flash.set(1, 0.86, 0.6, 0.5); for (const p of people.values()) if (p.online) emote(p, sorteio(['sorriso', 'riso', 'surpresa', 'gargalhada']), 0.8, Math.random() * 250, 2400, true); }
    else { const p = intro.l[i]; if (!people.has(p.id)) return true; cut(i % 2 ? 'close' : 'medio', p, null, now, 9000, { move: 'push', push: 0.12 }); emote(p, sorteio(['piscadela', 'deboche', 'sorriso', 'sim', 'beijo']), 0.95, 260, 0, true); }
    shot.speaker = null;
  }
  const luz = MARCA.golpes.filter((t) => e >= t).length + (e >= MARCA.pa ? 1 : 0); if (luz > intro.luz) { intro.luz = luz; flash.set(1, 0.82, 0.55, luz > 3 ? 0.5 : 0.3); shakeUntil = now + 260; shakeAmp = 0.005; }
  return true;
}
function cut(kind, p, q, now, dur, opt = {}) {
  const t12 = Math.tan(THREE.MathUtils.degToRad(12)), R = area(), aspect = camera.aspect * R.w / R.h;
  let ys = 0, ns = 0; for (const o of people.values()) if (o.y !== undefined) { ys += o.y; ns++; }
  const mid = ns ? ys / ns - 0.1 : wide.look.y;
  if (kind === 'abertura') {                             // começa no letreiro e desce, abrindo, até a prateleira inteira
    const y = neon ? neon.group.position.y : wide.look.y + 0.6;
    shot = { kind, subj: null, at: now, dur: dur || 4600, a: new THREE.Vector3(0.12, y, 1.45), b: wide.pos.clone(), look: new THREE.Vector3(0, y, 0), lookB: wide.look.clone(), ease: true };
  } else if (kind === 'passeio') {                       // a câmera desliza de um lado ao outro, mais perto que o plano aberto
    const span = Math.min(0.55, wide.pos.z * 0.07), z = wide.pos.z * 0.6, dirx = Math.random() < 0.5 ? -1 : 1;
    shot = { kind, subj: null, at: now, dur: dur || 6000, a: new THREE.Vector3(-span * dirx, mid + 0.05, z), b: new THREE.Vector3(span * dirx, mid + 0.05, z), look: new THREE.Vector3(-span * dirx * 0.5, mid, 0), lookB: new THREE.Vector3(span * dirx * 0.5, mid, 0) };
  } else if ((kind === 'aberto' || !p) && show.on && !show.brk && !palco.on && !intro && [...people.values()].some((o) => o.online && o.x !== undefined)) {
    // O plano geral do programa: só quem está na conversa, de perto, com a câmera um pouco acima dos olhos e fora do eixo
    // (como a câmera de conjunto de um talk show), contornando devagar. A cada vez, de um lado.
    const l = [...people.values()].filter((o) => o.online && o.x !== undefined), xs = l.map((o) => o.x), yy = l.map((o) => o.y), sx = Math.max(...xs) - Math.min(...xs), sy = Math.max(...yy) - Math.min(...yy);
    const c = new THREE.Vector3((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...yy) + Math.min(...yy)) / 2 - 0.03, 0), half = Math.max(0.37, (sy + 0.66) / 2, (sx + 0.66) / 2 / aspect), d = half / t12;
    geralLado = -geralLado; const ang = geralLado * Math.min(0.24, 0.5 / Math.max(1, sx + 0.4)), at = (a, k) => new THREE.Vector3(c.x + Math.sin(a) * d * k, c.y + 0.085 * d * k, Math.cos(a) * d * k);
    shot = { kind: 'aberto', subj: null, at: now, dur: dur || between(PACE.wideHold), a: at(ang, opt.pull ? 0.96 : 1.03), b: at(ang * 0.55, opt.pull ? 1.03 : 0.95), look: c };
  } else if (kind === 'aberto' || !p) shot = { kind: 'aberto', subj: null, at: now, dur: dur || between(PACE.wideHold), a: wide.pos.clone(), b: wide.pos.clone().lerp(wide.look, opt.pull ? -0.03 : 0.04), look: wide.look.clone() };
  else {
    const T0 = TAKES[kind] || TAKES.medio, c = new THREE.Vector3(p.x, p.y - 0.115 + (T0.up || 0), 0);
    let half = T0.half;
    if (opt.todos) { const l = opt.todos, xs = l.map((o) => o.x), yy = l.map((o) => o.y); c.set((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...yy) + Math.max(...yy)) / 2 - 0.09, 0); half = Math.max(0.3, (Math.max(...yy) - Math.min(...yy) + 0.58) / 2, (Math.max(...xs) - Math.min(...xs) + 0.5) / 2 / aspect); }
    else if (q) { c.set((p.x + q.x) / 2, (p.y + q.y) / 2 - 0.1, 0); half = Math.max(0.33, (Math.abs(p.x - q.x) + 0.52) / 2 / aspect, (Math.abs(p.y - q.y) + 0.64) / 2); }
    half = Math.max(half, (kind === 'olhos' ? 0.1 : 0.19) / aspect) / R.h;            // janela estreita: não corta o rosto
    // Lado fixo: a câmera fica do lado de dentro da prateleira. Quem está no meio é filmado de frente (ou de um lado sorteado uma vez).
    if (p.side === undefined) p.side = Math.abs(p.x) < 0.1 ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(p.x);
    const ang = q || opt.todos ? 0 : p.side * (Math.abs(p.x) < 0.1 && T0.ang < 0.5 ? T0.ang * 0.5 : T0.ang), d = half / t12, lift = T0.lift;
    const at = (a, dist) => new THREE.Vector3(c.x + Math.sin(a) * dist, c.y + lift, Math.cos(a) * dist);
    // o movimento dentro do plano: aproximar devagar, afastar, deslizar de lado ou contornar um pouco
    const move = opt.move || (q || kind === 'olhos' ? 'push' : ['push', 'push', 'trilho', 'arco'][Math.floor(Math.random() * 4)]);
    let a = at(ang, d), b = at(ang, d * (1 - (opt.push || 0.05)));
    if (move === 'pull') { a = at(ang, d * 0.8); b = at(ang, d * 1.05); }
    else if (move === 'trilho') { const s = d * 0.045 * (Math.random() < 0.5 ? -1 : 1); a = at(ang, d); a.x -= s; b = at(ang, d); b.x += s; }
    else if (move === 'arco') { const s = 0.07 * (Math.random() < 0.5 ? -1 : 1); a = at(ang - s, d); b = at(ang + s, d * 0.97); }
    shot = { kind, subj: opt.todos ? null : p, at: now, dur, a, b, look: c, roll: opt.roll || 0 };
  }
  if (api.onShot) api.onShot(shot.kind, shot.subj ? shot.subj.name : '', !!(shot.subj && !shot.subj.online));
}
// Um efeito da mesa de som mexe com a câmera: susto, tremor, plano aberto para os aplausos, e assim por diante.
function fx(id) {
  const now = performance.now();
  if (id === 'tambor' || id === 'buzina') { shakeUntil = now + (id === 'buzina' ? 800 : 480); shakeAmp = id === 'buzina' ? 0.014 : 0.009; }
  if (id === 'errou') flash.set(1, 0.1, 0.06, 0.55); else if (id === 'acertou') flash.set(0.2, 1, 0.5, 0.4);
  fxFaces(id);
  if (!directing() || !shot) return;
  const on = [...people.values()].filter((p) => p.online), pick = (not) => { const l = on.filter((p) => p !== not); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
  if (palco.on) {        // com algo na tela, os efeitos trocam o quadro, não a câmera
    if (state.modo === 'cheia') return; const f = (floor && floor.online ? floor : null) || pick(null);
    if (id === 'aplausos' || id === 'grilos') { if (on.length > 1) { vai('mesa', now); cut('mesa', on[0], null, now, 9000, { todos: on, move: 'push' }); shot.speaker = null; } } else if (/risada|suspense|errou|trombone|tambor/.test(id) && f) { const o = id === 'risada' ? pick(f) || f : f; vai('comenta', now); cut(id === 'trombone' ? 'alto' : 'close', o, null, now, 3400, { move: 'push', roll: id === 'errou' ? 0.14 : 0 }); shot.speaker = floor; }
    return;
  }
  const who = (floor && floor.online ? floor : null) || (lastSpeaker && people.has(lastSpeaker.id) && lastSpeaker.online ? lastSpeaker : null) || pick(null);
  if (id === 'suspense' && who) cut('olhos', who, null, now, 3600, { push: 0.2 });
  else if (id === 'tambor' && who && shot.subj !== who) cut('close', who, null, now, 3600, { move: 'push' });
  else if (id === 'aplausos') { if (shot.kind === 'passeio' && now - shot.at < 2500) return; cut('passeio', null, null, now, 4800); }
  else if (id === 'risada') { const o = pick(who) || who; if (o) cut('reacao', o, null, now, 3400, { move: 'arco' }); }
  else if (id === 'errou' && who) cut('close', who, null, now, 3400, { roll: 0.17 * (who.side || 1), move: 'push' });
  else if (id === 'trombone' && who) cut('alto', who, null, now, 4200, { move: 'pull' });
  else if (id === 'grilos') cut('aberto', null, null, now, 5200, { pull: true });
  else return;
  shot.speaker = floor && floor.online ? floor : null;
}
// Quem decide o quadro quando há algo na tela para comentar.
function dirigePalco(now, sp, on, any, briga) {
  const age = now - palco.since, sAge = shot ? now - shot.at : 1e9, falou = sp && now - floorSince > PACE.take, calado = !sp && now - floorSince > 3500;
  const tamanho = () => (shot && shot.kind === 'close' ? 'medio' : 'close');
  const pessoa = (mode, p, kind, dur) => { vai(mode, now); cut(kind || tamanho(), p, null, now, dur || between(PACE.hold)); shot.speaker = sp; if (sp) lastSpeaker = sp; };
  const conteudo = () => { vai('conteudo', now); cut('aberto', null, null, now, 9000); shot.speaker = null; };
  const todos = () => { vai('mesa', now); cut('mesa', on[0], null, now, 9000, { todos: on, move: 'push' }); shot.speaker = null; };
  if (state.modo === 'cheia') { if (palco.mode !== 'conteudo' || !shot) conteudo(); return; }
  const fixo = state.modo === 'lado', cara = on.find((p) => p.emo && !p.emo.auto && now - p.emo.at < 600 && now > p.emo.at) || on.find((p) => p.emo && /riso|surpresa|susto/.test(p.emo.kind) && now - p.emo.at < 500 && now > p.emo.at);
  if (!shot || (fixo && palco.mode === 'conteudo')) { if (fixo && on.length) return pessoa('comenta', sp || (lastSpeaker && lastSpeaker.online ? lastSpeaker : on[0])); return conteudo(); }
  if (palco.mode === 'conteudo') {
    if (briga && age > 2500 && on.length > 1) todos();
    else if (falou && age > 2200) pessoa('comenta', sp);
    else if (cara && age > 2500) pessoa('comenta', cara, 'reacao', 3600);
    return;
  }
  if (briga && palco.mode !== 'mesa' && age > 3500 && on.length > 1 && !fixo) return todos();
  if (palco.mode === 'mesa') { if (age > 7000 && !briga) { if (falou) pessoa('comenta', sp); else if (calado) conteudo(); } return; }
  if (falou && shot.speaker !== sp && sAge > (shot.kind === 'reacao' ? 2000 : PACE.min)) return pessoa('comenta', sp);
  if (calado && age > 4500 && sAge > 3000 && !fixo) return conteudo();
  if (palco.mode === 'canto') { if (age > 11000) pessoa('comenta', sp || shot.subj || on[0]); return; }
  if (sp && now - floorSince > 15000 && age > 11000 && sAge > 5000 && !fixo) return pessoa('canto', sp, 'medio', 12000);
  if (cara && shot.subj !== cara && sAge > 3000) return pessoa('comenta', cara, 'reacao', 3200);
  if (sAge >= shot.dur) { if (sp && shot.subj === sp && on.length > 1 && now - floorSince > 9000 && Math.random() < 0.5) pessoa('comenta', any(on, sp), 'reacao', between(PACE.react)); else if (sp || shot.subj) pessoa('comenta', sp || shot.subj); }
}
function direct(now) {
  const sp = floor && floor.online ? floor : null;
  if (sp !== lastFloor) { if (sp && lastFloor && sp !== lastFloor) swaps.push(now); lastFloor = sp; floorSince = now; }
  swaps = swaps.filter((t) => now - t < 9000);
  const on = [...people.values()].filter((p) => p.online), off = [];      // quem está na estante não entra nos cortes
  const talking = on.filter((p) => (p.jaw || 0) > 0.25).length;
  overlap = talking >= 2 ? overlap || now : 0;                                  // duas pessoas ao mesmo tempo, e desde quando
  const any = (list, not) => { const l = list.filter((p) => p !== not); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
  if (!shot && !intro) { cut(opening ? 'abertura' : 'aberto', null, null, now); opening = false; shot.speaker = null; }
  const age = shot ? now - shot.at : 0, busy = !!shot && shot.kind === 'abertura' && age < shot.dur;
  // quem fala: quase sempre fechado ou médio; de vez em quando de baixo para cima ou de perfil
  const tight = () => { const r = Math.random(); return r < 0.42 ? 'close' : r < 0.8 ? 'medio' : r < 0.91 ? 'heroi' : 'perfil'; };
  const speakerShot = (who) => { const errado = caos && caos.erra(who, on); cut(errado ? (Math.random() < 0.5 ? 'olhos' : 'close') : tight(), errado || who, null, now, between(PACE.hold)); shot.speaker = who; shot.since = now; lastSpeaker = who; };
  if (intro && dirigeAbertura(now)) { /* a música manda */ } else if (comTela() && !busy) {
    if (!palco.on) { const w = host.clientWidth || 1, h = host.clientHeight || 1; palco.on = true; palco.mode = ''; palco.cx = tvRect ? (tvRect.left + tvRect.width / 2) / w : 0.5; palco.cy = tvRect ? (tvRect.top + tvRect.height / 2) / h : 0.7; palco.h = tvRect ? tvRect.height / h : 0.2; palco.ox = palco.oy = 0; shot = null; }
    dirigePalco(now, sp, on, any, swaps.length >= 3 || (overlap && now - overlap > 1200)); if (swaps.length >= 3 && palco.mode === 'mesa') swaps = [];
    if (!shot) cut('aberto', null, null, now);
  } else if (busy) { /* a abertura vai até o fim */ }
  // Bate-boca (várias trocas seguidas ou gente falando junto): abre o plano e segura.
  else if ((swaps.length >= 3 || (overlap && now - overlap > 1200)) && shot.kind !== 'aberto' && age > 2500) { cut('aberto', null, null, now); shot.speaker = sp; swaps = []; }
  // Outra pessoa pegou a palavra de verdade (não foi só um "aham"), e o plano atual já durou o mínimo.
  else if (sp && shot.speaker !== sp && now - floorSince > PACE.take && age > (shot.kind === 'reacao' ? 2000 : PACE.min) && !(shot.kind === 'aberto' && swaps.length >= 2)) {
    const prev = lastSpeaker && lastSpeaker !== sp && people.has(lastSpeaker.id) && lastSpeaker.online ? lastSpeaker : null;
    if (prev && Math.abs(prev.x - sp.x) < DX * 1.2 && prev.y === sp.y && Math.random() < 0.25) { cut('dupla', sp, prev, now, between(PACE.hold)); shot.speaker = sp; lastSpeaker = sp; } else speakerShot(sp);
  } else if (age >= shot.dur) {
    if (sp) {
      const r = Math.random(), longTalk = now - floorSince > 12000;
      if (shot.subj !== sp) speakerShot(sp);                                                          // volta para quem fala
      else if (longTalk && r < 0.45 && (on.length > 1 || off.length)) { cut('reacao', (Math.random() < 0.12 && any(off)) || any(on, sp) || any(off), null, now, between(PACE.react)); shot.speaker = sp; }
      else if (longTalk && r < 0.72) { const was = shot.kind; let k = tight(); if (k === was) k = was === 'close' ? 'medio' : 'close'; cut(k, sp, null, now, between(PACE.hold)); shot.speaker = sp; }   // muda o tamanho do quadro
      else if (longTalk && r < 0.78) { cut('olhos', sp, null, now, 2800, { push: 0.12 }); shot.speaker = sp; }
      else if (longTalk && on.length > 2) { cut(Math.random() < 0.5 ? 'passeio' : 'aberto', null, null, now, 5000); shot.speaker = sp; }
      else shot.dur += 4000;                                                                          // fala ainda curta: segura o plano
    } else if (shot.kind !== 'aberto' && shot.kind !== 'passeio') { cut(Math.random() < 0.35 ? 'passeio' : 'aberto', null, null, now); shot.speaker = null; }       // silêncio: abre
    else { cut('reacao', (Math.random() < 0.2 && any(off)) || any(on) || any(off), null, now, between(PACE.tour)); shot.speaker = null; }   // e passeia devagar pelos rostos
  }
  let k = clamp((now - shot.at) / shot.dur); if (shot.ease) k = k * k * (3 - 2 * k);
  camera.position.lerpVectors(shot.a, shot.b, k);
  if (shot.lookB) lookT.lerpVectors(shot.look, shot.lookB, k); else lookT.copy(shot.look);
  // câmera na mão: um nadinha de vida nos planos fechados
  if (!calm) { const t = now / 1000, near = clamp(1.6 / Math.max(0.8, camera.position.z) - 0.15); camera.position.x += Math.sin(t * 1.3) * 0.0022 * near; camera.position.y += Math.sin(t * 1.7 + 2) * 0.0018 * near; }
  camera.lookAt(lookT);
  if (shot.roll) camera.rotateZ(shot.roll);
  if (palco.on) {                       // desloca o quadro para a pessoa cair na área livre, sem entortar a imagem
    const R = area(), w = host.clientWidth || 1, h = host.clientHeight || 1; palco.ox += (0.5 - R.cx - palco.ox) * palco.k; palco.oy += (0.5 - R.cy - palco.oy) * palco.k;
    camera.setViewOffset(w, h, palco.ox * w, palco.oy * h, w, h);
  }
}
// Prende um objeto à frente da câmera, na posição e no tamanho pedidos (frações do quadro). e: 0 na bancada, 1 na frente.
const fV = new THREE.Vector3(), fQ = new THREE.Quaternion(), fF = new THREE.Vector3(), fU = new THREE.Vector3(), fR = new THREE.Vector3();
function naFrente(g, cx, cy, h, alt, meio, fundo, D, e, base) {   // alt, meio e fundo: altura da tela e onde ela fica dentro do objeto
  const vh = 2 * D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), vw = vh * camera.aspect, s = h * vh / alt, m = camera.matrixWorld.elements, ox = palco.on ? palco.ox : 0, oy = palco.on ? palco.oy : 0;
  fR.set(m[0], m[1], m[2]); fU.set(m[4], m[5], m[6]); fF.set(-m[8], -m[9], -m[10]); fQ.setFromRotationMatrix(camera.matrixWorld);
  fV.copy(camera.position).addScaledVector(fF, D + fundo * s).addScaledVector(fR, (cx + ox - 0.5) * vw).addScaledVector(fU, (0.5 - cy - oy) * vh - meio * s);
  if (e >= 1) { g.position.copy(fV); g.quaternion.copy(fQ); g.scale.setScalar(s); return; }
  g.position.set(base.x, base.y, base.z).lerp(fV, e); g.quaternion.identity().slerp(fQ, e); g.scale.setScalar(base.s + (s - base.s) * e);
}
let frente = 0, tecla = 0;
function emCena(now, dt) {
  camera.updateMatrixWorld();
  if (palco.on && !comTela()) sairPalco();
  palco.k = Math.min(1, dt * 5.5);
  if (palco.on) {
    const Q = quadro(palco.mode), k = palco.k; palco.cx += (Q.cx - palco.cx) * k; palco.cy += (Q.cy - palco.cy) * k; palco.h += (Q.h - palco.h) * k;
    naFrente(props.tv.g, palco.cx, palco.cy, palco.h, objetos.TV.sh, props.tv.screen.position.y, 0.1062, 0.42, 1); props.tv.g.visible = false;
  }
  // o terminal vem para perto quando estou escrevendo
  frente += ((state.digita ? 1 : 0) - frente) * Math.min(1, dt * 7); if (frente < 0.004) frente = 0;
  const t = props.chat; if (!t) return;
  if (frente > 0) {
    // o corpo do terminal tem .46 × .31; a imagem, .398 × .184
    const a = camera.aspect, em = a < 1, larg = em ? 0.92 : palco.on ? 0.36 : 0.42, w = larg * 0.865, h = w * a / 2.163, e = frente * frente * (3 - 2 * frente), pulo = Math.max(0, 1 - (now - tecla) / 110) * 0.004;
    naFrente(t.g, em ? 0.5 : 0.018 + larg / 2, (em ? 0.09 + h * 0.62 : 0.9 - h * 0.95) + pulo, h, 0.184, 0.165, 0.112, show.on ? 0.34 : 1.15, e, { x: t.g.userData.bx, y: t.baseY, z: t.g.userData.bz, s: t.size || 1 }); t.solto = true;
  } else if (t.solto) { t.solto = false; t.g.quaternion.identity(); t.g.position.set(t.g.userData.bx, t.baseY, t.g.userData.bz); }
  if (state.tela || frente > 0) telas();
}

// ---------- animação ----------
const euler = new THREE.Euler(), mat4 = new THREE.Matrix4();
function span(ms) {
  const m = Math.floor(ms / 60e3);
  if (m < 60) return m + ' min';
  if (m < 48 * 60) return Math.floor(m / 60) + ' h';
  return Math.floor(m / 1440) + ' d';
}
function puff(p, size, x, y, z) {
  const b = p.bubbles.find((x) => x.userData.life <= 0); if (!b) return;
  b.userData.life = 1; if (x === undefined) b.position.set((Math.random() - 0.5) * 0.07, -0.19, 0.1 + Math.random() * 0.03); else b.position.set(x, y, z); b.scale.setScalar(size); b.visible = true;
}
// Riso pega: quem está por perto ri junto, cada um no seu tempo e do seu tamanho.
function spread(from, kind) {
  for (const o of people.values()) {
    if (o === from || !o.online || o.live || Math.random() > 0.6 * ((JEITO[o.dressed] || JEITO.t1).riso || 1)) continue;
    emote(o, kind === 'riso' && Math.random() < 0.6 ? 'riso' : 'sorriso', 0.45 + Math.random() * 0.5, 250 + Math.random() * 900, 0, true);
  }
}
// Música tocando: cada um curte do seu jeito, no mesmo compasso. O som vem de fora (YouTube, rádio), então o app
// não escuta a batida: o compasso é fixo, só para dar clima.
function groove(p, tg, now, dt, able) {
  const want = able && state.music && state.inCall && !calm ? 1 : 0;
  p.vibe = (p.vibe || 0) + (want - (p.vibe || 0)) * Math.min(1, dt * 0.8);
  if (p.vibe < 0.02) return;
  const a = p.vibe * ((p.jaw || 0) > 0.12 ? 0.35 : 1), b = now / 1000 * (104 / 60) * Math.PI * 2, style = Math.floor(p.seed) % 4, turn = Math.sin(b / 16 + p.seed) > 0 ? 1 : 0.45;
  if (style === 0) { H.pitch += (0.5 + 0.5 * Math.cos(b)) * 0.09 * a * turn; H.bob -= (0.5 + 0.5 * Math.cos(b)) * 0.004 * a; }                    // balança a cabeça para a frente
  else if (style === 1) { H.roll += Math.sin(b / 2) * 0.12 * a * turn; H.bob += Math.abs(Math.sin(b / 2)) * 0.005 * a; }                            // de um lado para o outro
  else if (style === 2) { H.yaw += Math.sin(b / 2) * 0.09 * a * turn; H.pitch += Math.cos(b) * 0.035 * a; }                                        // desliza o pescoço
  else { H.pitch += Math.cos(b / 2) * 0.03 * a; H.roll += Math.sin(b / 4) * 0.05 * a; }                                                            // o contido
  if (!p.emo && turn === 1) {
    if (style === 1 || style === 3) { tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = Math.max(tg[U.eyeBlinkLeft], 0.8 * a); tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], 0.35 * a); }      // de olhos fechados, sentindo
    else { const s = style === 0 ? 0.5 : 0.25; tg[U.mouthPucker] = Math.max(tg[U.mouthPucker], (style === 0 ? 0.45 : 0) * a); tg[U.browDownLeft] = Math.max(tg[U.browDownLeft], s * a); tg[U.browDownRight] = Math.max(tg[U.browDownRight], s * a); }   // cara de "que som"
  }
}
// O rosto de quem fala, tirado só da voz: melodia nas sobrancelhas, força nos olhos, um jeito diferente a cada frase, um
// fecho ao terminar, a pergunta que sobe no fim. E o riso: rajadas curtas e regulares, com a voz acima do normal.
const sorteio = (l) => l[Math.floor(Math.random() * l.length)];
function prosody(p, tg, now) {
  const j = p.jaw || 0, tone = p.tone || 0; if (now - (p.lastLoud || 0) >= 350) return;
  const k = clamp(j * 1.6), up = Math.max(0, tone) * 0.75 * k, add = (n, v) => { if (tg[U[n]] < v) tg[U[n]] = v; }, dois = (n, v) => { add(n + 'Left', v); add(n + 'Right', v); };
  add('browInnerUp', up); dois('browOuterUp', up * 0.9);
  if (tone < -0.25) dois('browDown', -tone * 0.4 * k);
  const hot = p.hot || 0;                                  // mais alto que o costume: empolgou
  dois('eyeWide', hot * 0.7); dois('browOuterUp', hot * 0.6); add('browInnerUp', hot * 0.4); add('bocao', hot * 0.55); add('olhao', hot * 0.3); p.quente = (p.quente || 0) + (hot - (p.quente || 0)) * 0.2;
  const a = (p.attAmp || 0) * clamp((now - p.phrase) / 400), at = p.att || 1, L = p.lado > 0 ? 'Left' : 'Right', R = p.lado > 0 ? 'Right' : 'Left';
  if (at < 0.3) { dois('mouthSmile', 0.4 * a); dois('cheekSquint', 0.3 * a); add('browInnerUp', 0.2 * a); }                                  // fala sorrindo
  else if (at < 0.45) { dois('browDown', 0.45 * a); dois('eyeSquint', 0.35 * a); }                                                           // fala sério
  else if (at < 0.62) { add('browOuterUp' + L, 0.8 * a); add('browDown' + R, 0.4 * a); add('mouth' + L, 0.25 * a); add('mouthSmile' + L, 0.25 * a); }      // irônico
  else if (at < 0.74) { add('browInnerUp', 0.75 * a); dois('mouthFrown', 0.3 * a); }                                                          // queixoso
  else if (at < 0.86) { dois('eyeWide', 0.45 * a); dois('browOuterUp', 0.5 * a); add('browInnerUp', 0.3 * a); }                               // contando um segredo
  const sk = (p.skew || 0) * k; add(sk > 0 ? 'mouthLeft' : 'mouthRight', Math.abs(sk) * 0.5); add(sk > 0 ? 'jawLeft' : 'jawRight', Math.abs(sk) * 0.3);      // a boca não abre igual dos dois lados
}
// O que a voz de cada um conta para a conversa: começo e fim de frase, a pausa que pede resposta, pergunta, riso, "hmm".
// Vale para todos, com câmera ou sem; o rosto de quem está na câmera continua sendo o da câmera.
function ouvirFala(p, now) {
  const j = p.jaw || 0, tone = p.tone || 0, eu = !p.live;
  if (j > 0.25) {
    if (now - (p.lastLoud || 0) > 800) { p.phrase = now; p.att = Math.random(); p.attAmp = 0.5 + Math.random() * 0.5; p.skew = (Math.random() - 0.5) * 0.5; p.auge = 0; p.tons = []; }
    p.lastLoud = now; p.deixa = false; p.loudAvg = (p.loudAvg === undefined ? j : p.loudAvg + (j - p.loudAvg) * 0.01);
    if (now - (p.voiced || 0) < 130 && p.tons) { p.tons.push(tone); if (p.tons.length > 300) p.tons.shift(); }
  }
  p.hot = j > 0.25 ? clamp((j - (p.loudAvg || 0.5) - 0.12) * 2.6) : 0; p.auge = Math.max(p.auge || 0, p.hot);
  const talking = now - (p.lastLoud || 0) < 350, dur = (p.lastLoud || 0) - (p.phrase || 0), calou = now - (p.lastLoud || 0);
  // a pausa curta no meio da fala é a deixa de quem ouve: é ali que as pessoas acenam e dizem "aham"
  if (!p.deixa && calou > 190 && calou < 340 && dur > 1300 && floor === p) { p.deixa = true; reage(p, 'pausa', now); }
  if (p.wasTalking && !talking) {                          // acabou a frase
    p.fimFrase = now; p.fita = null; if (eu) p.blink = now + 60;
    if (debug.frases) debug.frases.push([p.id, Math.round(dur), pergunta(p), (p.tons || []).map((v) => +v.toFixed(2))]);
    if (dur > 450 && pergunta(p)) { if (eu) emote(p, 'pergunta', 0.9, 0, 0, true); reage(p, 'pergunta', now); }
    else if (dur > 1500) { if (eu && Math.random() < 0.3) emote(p, sorteio(['sorrisinho', 'sorrisinho', 'aperto', 'aceno', 'sorriso']), 0.7, 120, 0, true); reage(p, p.auge > 0.75 ? 'forte' : 'frase', now); }
  }
  p.wasTalking = talking;
  if (now - (p.voiced || 0) > 220 && p.tone) p.tone *= 0.9;
  // "hmm": som de boca fechada sustentado. Quem faz está pensando.
  if (p.v && p.v.fech > 0.55 && j > 0.2) { p.hm = p.hm || now; if (eu && now - p.hm > 520 && now - (p.hmAt || 0) > 6000) { p.hmAt = now; emote(p, 'pensando', 0.8, 0, 2000, true); } } else p.hm = 0;
  // riso: rajadas curtas, separadas por silêncio e muito regulares (a fala tem sílabas no mesmo passo, mas emendadas e irregulares)
  if (j > 0.32 && p.jawLow) { p.jawLow = false; (p.ons || (p.ons = [])).push(now); (p.vaos || (p.vaos = [])).push(now - (p.lowAt || now)); if (p.ons.length > 8) { p.ons.shift(); p.vaos.shift(); } p.skew = (Math.random() - 0.5) * 0.5; } else if (j < 0.12) { if (!p.jawLow) p.lowAt = now; p.jawLow = true; }
  if (p.ons && p.ons.length >= 5 && now - p.ons[p.ons.length - 1] < 400) {
    const o = p.ons.slice(-5), d = [o[1] - o[0], o[2] - o[1], o[3] - o[2], o[4] - o[3]], m = (o[4] - o[0]) / 4, torto = Math.max(...d.map((x) => Math.abs(x - m))) / m;
    if (m > 140 && m < 330 && torto < 0.3 && Math.min(...p.vaos.slice(-4)) >= 55 && (tone > 0.2 || torto < 0.16)) {      // entre uma rajada e outra há silêncio de verdade
      const ria = p.emo && /riso|gargalhada/.test(p.emo.kind), agora = p.rindo && now - p.rindoAt < 1200; p.rindoAt = now;
      if (!agora) { p.rindo = now; if (eu) emote(p, 'riso', 0.95, 0, 1500, true); spread(p, 'riso'); if (api.onPlateia) api.onPlateia('riso'); }
      else if (eu && ria && now - p.rindo > 1600 && p.emo.kind === 'riso' && p.emo.auto) { p.emo = null; emote(p, 'gargalhada', 0.95, 0, 2600, true); }      // riso comprido vira gargalhada
      else if (eu) emote(p, ria ? p.emo.kind : 'riso', 0.95, 0, 1500, true);
    }
  }
}
// Pergunta: a voz termina mais aguda do que esteve no meio da frase.
function pergunta(p) {
  const t = p.tons; if (!t || t.length < 10) return false; const fim = t.slice(-5), meio = t.slice(0, -5).sort((a, b) => a - b), med = meio[meio.length >> 1];
  return fim.reduce((a, b) => a + b, 0) / fim.length - med > 0.2 && fim[fim.length - 1] > med + 0.12;
}
// Quem ouve responde na hora certa e com medida: na pausa, um só (de preferência aquele para quem se está falando); no fim
// da frase, um ou dois; pergunta e fala empolgada mexem com mais gente. Cada cabeça tem o seu repertório.
function reage(de, oque, now) {
  if (oque !== 'pausa' && de.ultReage && now - de.ultReage < 2200) return; if (oque !== 'pausa') de.ultReage = now;
  const l = [...people.values()].filter((o) => o !== de && o.online && !o.live && (o.jaw || 0) < 0.1 && now - (o.spoke || 0) < TIRED_MS && !(o.emo && !o.emo.auto));
  if (!l.length) return; l.sort((a, b) => (b.id === de.fita ? 9 : 0) - (a.id === de.fita ? 9 : 0) + (a.ultBC || 0) - (b.ultBC || 0));      // primeiro com quem se fala; depois quem está há mais tempo sem reagir
  const d = () => 140 + Math.random() * 420, gosto = (o) => (JEITO[o.dressed] || JEITO.t1).bc || ['aceno', 'sorrisinho'], faz = (o, kind, amp, dur) => { o.ultBC = now; emote(o, kind, amp, d(), dur || 0, true); };
  if (oque === 'pausa') { for (const o of l) if (Math.random() < 0.3 && now - (o.blink || 0) > 1200) o.blink = now + 120 + Math.random() * 320;
    { const o = l[0], longa = now - (de.phrase || now) > 9000; if (longa && now - (o.ultLonga || 0) > 20000 && Math.random() < 0.35) { o.ultLonga = o.ultBC = now; o.blinkLonga = true; o.blink = now + 260; emote(o, 'aceno', 0.55, 200, 0, true); return; } }
    const o = l[0]; if (now - (o.ultBC || 0) > 4800 && Math.random() < 0.55) faz(o, Math.random() < 0.6 ? 'aceno' : sorteio(gosto(o)), 0.4 + Math.random() * 0.35); return; }
  if (oque === 'pergunta') { faz(l[0], sorteio(['pensando', 'duvida', 'pensando', 'espia']), 0.75, 1900); if (l[1] && Math.random() < 0.5) faz(l[1], sorteio(['duvida', 'pergunta', 'aperto']), 0.6); return; }
  if (oque === 'forte') { if (api.onPlateia) api.onPlateia('palmas'); l.forEach((o, i) => { if (Math.random() < (i ? 0.45 : 0.9)) faz(o, sorteio(['surpresa', 'sorriso', 'duvida', 'sorriso', Math.random() < 0.2 ? 'caraca' : 'sim']), 0.6 + Math.random() * 0.3); }); return; }
  let n = 0; for (const o of l) { if (now - (o.ultBC || 0) > 3000 && Math.random() < (n ? 0.22 : 0.6)) { faz(o, sorteio(gosto(o)), 0.5 + Math.random() * 0.35); if (++n > 1) break; } }
}
// ---------- a conversa como um todo ----------
// Olhar para alguém: os olhos vão primeiro, a cabeça atrás. puxa: um chamado de atenção com atraso, de cada um no seu tempo.
const mira = (p, x, y) => { p.gyaw = clamp((x - p.x) * 0.95, -0.62, 0.62); p.gpitch = clamp((p.y - y) * 0.55, -0.3, 0.34); };
function olhem(alvo, chance, dur, exceto) { const now = performance.now(); for (const o of people.values()) if (o !== alvo && o !== exceto && o.online && !o.live && o.x !== undefined && Math.random() < chance) o.puxa = { x: alvo.x, y: alvo.y, at: now + 150 + Math.random() * 650, ate: now + dur * (0.8 + Math.random() * 0.6) }; }
const acordados = (now, fora) => [...people.values()].filter((o) => o !== fora && o.online && !o.live && o.x !== undefined && now - (o.spoke || 0) < TIRED_MS);
const papo = { quem: null, antes: null, calado: 0, limite: 9000, vezes: 0, choque: 0, bateu: false };
function conversa(now) {
  if (floor !== papo.quem) { if (papo.quem) papo.antes = papo.quem; if (!floor) { papo.calado = now; papo.limite = 8000 + Math.random() * 4000; papo.vezes = 0; } papo.quem = floor; }
  // dois falando ao mesmo tempo: os outros olham de um para o outro, e quem tinha a palavra não gosta
  const altos = []; for (const o of people.values()) if (o.online && (o.jaw || 0) > 0.3) altos.push(o);
  if (altos.length > 1) { papo.choque = papo.choque || now; papo.choqueAt = now; if (!papo.bateu && now - papo.choque > 900) { papo.bateu = true; const intruso = altos.find((o) => o !== floor) || altos[1], l = acordados(now).filter((o) => !altos.includes(o));
    for (const o of l) o.puxa = { x: intruso.x, y: intruso.y, at: now + 100 + Math.random() * 400, ate: now + 900 + Math.random() * 600 };
    if (l[0]) emote(sorteio(l), sorteio(['espia', 'espia', 'surpresa', 'deboche']), 0.7, 300, 0, true); if (floor && !floor.live && Math.random() < 0.6) emote(floor, sorteio(['aperto', 'duvida', 'raiva']), 0.55, 200, 1400, true); } }
  else if (now - (papo.choqueAt || 0) > 600) { papo.choque = 0; papo.bateu = false; }
  // silêncio que se arrasta: alguém espia, os olhares se cruzam, alguém solta um muxoxo
  if (!floor && papo.calado && papo.vezes < 2 && now - papo.calado > papo.limite && !state.music && !state.digita) {
    const l = acordados(now); papo.vezes++; papo.limite += 9000 + Math.random() * 6000; if (l.length < 2 || [...people.values()].some((o) => o.online && o.canta > 0.05)) return;
    const a = sorteio(l), b = sorteio(l.filter((o) => o !== a)); emote(a, papo.vezes === 1 ? 'espia' : sorteio(['pensando', 'tedio', 'aperto']), 0.8, 0, 0, true);
    b.puxa = { x: a.x, y: a.y, at: now + 700, ate: now + 2600 }; a.puxa = { x: b.x, y: b.y, at: now + 1700, ate: now + 3400 }; emote(b, sorteio(['aperto', 'sorrisinho', 'duvida']), 0.6, 1500, 0, true);
  }
}
// Alguém entrou ou saiu: a prateleira repara.
function chegou(p, now) { if (now - startedAt < 4000) return; olhem(p, 0.85, 2000); const l = acordados(now, p).sort(() => Math.random() - 0.5).slice(0, 2); l.forEach((o, i) => emote(o, sorteio(i ? ['aceno', 'sorrisinho'] : ['sorriso', 'sorrisinho', 'sim']), 0.7, 500 + Math.random() * 900, 0, true)); if (!p.live) emote(p, 'sorriso', 0.8, 2700, 1800, true); }
function saiu(p, now) { olhem(p, 0.6, 1500); const l = acordados(now, p); if (l.length) emote(sorteio(l), sorteio(['triste', 'aceno', 'aperto']), 0.5, 500 + Math.random() * 600, 0, true); }
// Uma careta pedida por alguém mexe com os outros: cada careta tem as suas respostas.
const RESPOSTA = { gargalhada: ['riso', 'riso', 'sorriso', 'gargalhada'], susto: ['susto', 'duvida', 'riso'], surpresa: ['surpresa', 'duvida'], caraca: ['surpresa', 'caraca', 'duvida'], choro: ['triste', 'triste', 'riso', 'aperto'], triste: ['triste', 'aperto'], raiva: ['espia', 'susto', 'aperto', 'riso'], lingua: ['riso', 'lingua', 'deboche'],
  beijo: ['vergonha', 'beijo', 'nojo', 'riso'], nojo: ['nojo', 'riso'], deboche: ['duvida', 'deboche', 'aperto'], bocejo: ['bocejo', 'bocejo', 'tedio'], piscadela: ['vergonha', 'piscadela', 'sorrisinho'], zonzo: ['duvida', 'riso'], ai: ['ai', 'riso', 'susto'], vergonha: ['riso', 'sorrisinho'], duvida: ['duvida', 'pensando'], pensando: ['pensando'], tedio: ['tedio', 'bocejo'] };
function responde(p, kind) {
  const r = RESPOSTA[kind]; if (!r) return; const now = performance.now(); olhem(p, 0.8, 1800);
  for (const o of acordados(now, p)) if (Math.random() < 0.5) emote(o, sorteio(r), 0.5 + Math.random() * 0.4, kind === 'bocejo' ? 1800 + Math.random() * 3000 : 350 + Math.random() * 900, 0, true);
}
// Bocejo pega. Só em silêncio comprido.
let bocejoAt = 0;
function bocejar(now) {
  if (now < bocejoAt) return; bocejoAt = now + 70e3 + Math.random() * 90e3; if (!floor && now - floorAt > 60e3 && !state.music) { const l = [...people.values()].filter((p) => p.online && !p.live && now - p.spoke < SLEEP_MS); if (!l.length) return; const p = sorteio(l); emote(p, 'bocejo', 1, 0, 0, true); for (const o of l) if (o !== p && Math.random() < 0.45) emote(o, 'bocejo', 0.9, 2600 + Math.random() * 5000, 0, true); }
}
// O que cada efeito da mesa de som provoca nos rostos.
const FX_FACE = { risada: ['riso', 'gargalhada', 'riso', 'sorriso'], aplausos: ['sorriso', 'sim', 'sorriso'], tambor: ['espia', 'surpresa', 'caraca'], trombone: ['choro', 'triste', 'tedio', 'vergonha'], suspense: ['espia', 'espia', 'surpresa'],
  errou: ['ai', 'vergonha', 'riso', 'deboche'], acertou: ['surpresa', 'sorriso', 'sim'], grilos: ['tedio', 'espia', 'aperto', 'bocejo'], buzina: ['susto'], vinheta: ['sorriso', 'sim'], volta: ['sorriso'] };
function fxFaces(id) {
  const kinds = FX_FACE[id]; if (!kinds) return;
  const now = performance.now();
  for (const p of people.values()) {
    if (!p.online) continue;
    if (id === 'buzina') { if (now - p.spoke > TIRED_MS) { p.spoke = now - TIRED_MS + 60000; p.wake = now; } }     // buzina acorda quem estava pescando
    else if (p.live || Math.random() > 0.85) continue;
    emote(p, kinds[Math.floor(Math.random() * kinds.length)], 0.6 + Math.random() * 0.4, id === 'buzina' ? Math.random() * 120 : 150 + Math.random() * 800, 0, true);
  }
}

const GAIN = USED.map((n) => (n === 'browInnerUp' ? 2 : /^browOuterUp/.test(n) ? 1.3 : /^browDown/.test(n) ? 1.1 : 1)), LINGUA = { y: 0.004, z: 0.004 }, corT = new THREE.Color();
// Dublando a música: a boca certa e o resto exagerado. A cada frase a pessoa muda de personagem.
const ESTRELA = ['diva', 'roqueiro', 'romantico', 'festeiro', 'tenor'];
function dublar(p, tg, now, t, dt) {
  const c = canto.agora(now); if (!c) { p.canta = 0; return; }
  p.canta = (p.canta || 0) + (c.forca - (p.canta || 0)) * Math.min(1, dt * 18); if (c.forca > 0.1) { p.spoke = now; }
  const f = c.forca, L = c.longa, ab = c.v.ab, mais = (n, x) => { if (tg[U[n]] < x) tg[U[n]] = x; }, dois = (n, x) => { mais(n + 'Left', x); mais(n + 'Right', x); }, k = calm ? 0.35 : 1;
  const tipo = ESTRELA[Math.floor(Math.abs(Math.sin((c.frase + 1) * 12.9 + p.seed * 7.3)) * 997) % 5], lado = Math.sin(c.frase * 2.4 + p.seed) > 0 ? 1 : -1;
  if (c.pausa || f < 0.03) { dois('mouthSmile', 0.35); mais('browInnerUp', 0.2); H.roll += Math.sin(t * 3.2) * 0.07 * k; H.pitch += 0.04 * k; return; }      // respira e curte até a próxima frase
  if (c.inicio < 0.22) { const a = 1 - c.inicio / 0.22; H.pitch -= 0.12 * a * k; dois('noseSneer', 0.3 * a); }                                          // o fôlego antes de atacar
  tg[U.jawOpen] *= 0.4; articular(tg, c.v, Math.min(1, f * 1.15));
  tg[U.jawOpen] = Math.min(1, tg[U.jawOpen] * 1.6 + L * 0.3 * (1 - c.v.arr * 0.6)) * (1 + Math.sin(t * 36) * 0.09 * L);                                     // nota longa treme no queixo
  for (const n of ['mouthFunnel', 'mouthPucker', 'mouthStretchLeft', 'mouthStretchRight', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight']) tg[U[n]] = Math.min(1.2, tg[U[n]] * 1.45);
  mais('bocao', f * (0.35 + 0.35 * ab) + L * 0.4); mais('queixo', f * ab * 0.7 + L * 0.35);
  H.pitch += (f * 0.07 - L * 0.3) * k; H.sq += (f * 0.02 + L * 0.03) * k; p.solta = Math.max(p.solta || 0, f * 0.08 + L * 0.2);
  if (tipo === 'diva') { dois('browOuterUp', 0.7); mais('browInnerUp', 0.6 + L * 0.7); dois('eyeBlink', 0.35 + L * 0.65); H.roll += Math.sin(t * 2.1) * 0.16 * k; H.yaw += lado * (0.1 + L * 0.14) * k; }
  else if (tipo === 'roqueiro') { dois('browDown', 0.9); dois('noseSneer', 0.5 + f * 0.4); dois('eyeSquint', 0.5); H.pitch += Math.sin(t * 13) * 0.11 * f * k; H.yaw += Math.sin(t * 47) * 0.02 * L * k; H.roll += lado * 0.1 * k; }
  else if (tipo === 'romantico') { mais('browInnerUp', 1.2); dois('eyeBlink', 0.5 + L * 0.45); dois('mouthFrown', 0.25); H.roll += lado * (0.14 + 0.1 * L) * k; H.yaw += Math.sin(t * 1.4) * 0.14 * k; }
  else if (tipo === 'festeiro') { dois('eyeWide', 0.7); dois('browOuterUp', 0.8 * f + 0.2); mais('browInnerUp', 0.5); dois('mouthSmile', 0.45); mais('olhao', 0.25 + 0.3 * L); H.yaw += Math.sin(t * 5.5) * 0.2 * k; H.roll += Math.cos(t * 5.5) * 0.1 * k; H.bob += Math.abs(Math.sin(t * 5.5)) * 0.007 * k; }
  else { dois('browOuterUp', 0.5 + L * 0.7); mais('browInnerUp', 0.4 + f * 0.5); mais('queixo', f * 0.9); mais('bocao', f * 0.8); mais('cuca', L * 0.35); dois('eyeWide', L * 0.8); H.yaw += lado * 0.12 * k; H.pitch -= 0.06 * k; }
}
// Os "z" de quem dorme: três letrinhas por pote, uma a cada sopro, subindo e crescendo.
let zTex = null;
function zzz(p, now) {
  if (!zTex) { const k = objetos.canvasTex(64, 64); k.g.font = 'italic 800 54px Georgia, serif'; k.g.textAlign = 'center'; k.g.textBaseline = 'middle'; k.g.fillStyle = '#eafcff'; k.g.fillText('z', 32, 30); k.t.needsUpdate = true; zTex = k.t; }
  if (!p.zs) { p.zs = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData.t0 = -1e9; p.bubbles[0].parent.add(s); return s; }); p.zi = 0; }
  p.zs[p.zi = (p.zi + 1) % 3].userData.t0 = now;
}
function animate(p, now, dt, speaker) {
  const t = now / 1000 + p.seed, tg = p.tg || (p.tg = new Float32Array(USED.length));
  tg.fill(0); if (!p.meta) p.meta = new Float32Array(USED.length);
  if (!p.vel) { p.vel = new Float32Array(USED.length); p.cor = [1, 1, 1]; p.ferve = 0; p.lado = Math.floor(p.seed * 7) % 2 ? 1 : -1; p.my = new Mola(9.5, 0.72); p.mp = new Mola(9.5, 0.7); p.mr = new Mola(8, 0.62); p.mb = new Mola(11, 0.45); p.ms = new Mola(16, 0.35); }
  if (p.cur.length !== USED.length) p.cur = new Float32Array(USED.length);
  let yaw = 0, pitch = 0, roll = 0, bob = Math.sin(t * 0.6) * 0.004;
  if (p.fake) Object.assign(p, p.fake(now)); else if (p.online) hear(p); else { p.jaw = 0; p.v = null; }
  if (p.fake && !p.v) p.v = Object.assign(calada(), { ab: 0.7, arr: p.jaw ? (p.round || 0) / p.jaw : 0 });
  if (p.online) ouvirFala(p, now);
  if (p.jaw > 0.2) p.spoke = now;
  const quiet = now - p.spoke;
  const face = p.me ? mine : (p.peer && p.peer.face);
  const faceAt = p.me ? mineAt : (p.peer && p.peer.faceAt) || 0;
  const live = p.online && Array.isArray(face) && face.length >= 5 + CAM.length && now - faceAt < 1500;
  let mood = 'on';
  if (!p.online) mood = 'sono';
  else if (!live && quiet > SLEEP_MS) mood = 'sono';
  else if (!live && quiet > TIRED_MS) mood = 'cansado';

  if (mood === 'sono') {
    // Dormindo de verdade: respira fundo, ronca de boca aberta, solta um "z" a cada sopro e de vez em quando se ajeita.
    const d = p.dorme || (p.dorme = { lado: p.seed % 2 < 1 ? 1 : -1, l: 0, mexe: -1e9, vez: now + 12000 + Math.random() * 30000, z: 0, fora: false });
    const f = t * (1.35 + (p.seed % 1) * 0.3) + p.seed * 5, cheio = Math.sin(f), entra = Math.max(0, Math.cos(f)), sai = Math.max(0, -Math.cos(f));
    if (now > d.vez) { d.vez = now + 25000 + Math.random() * 45000; d.mexe = now; if (Math.random() < 0.6) d.lado = -d.lado; }
    d.l += (d.lado - d.l) * Math.min(1, dt * 1.6); const m = clamp((now - d.mexe) / 1700), ajeita = m < 1 ? Math.sin(m * Math.PI) : 0;
    tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = 1; tg[U.browInnerUp] = 0.2 + entra * 0.25;
    tg[U.jawOpen] = 0.1 + entra * 0.2 + sai * 0.16; tg[U.mouthFunnel] = sai * (0.45 + Math.sin(t * 41) * 0.12); tg[U.mouthPucker] = sai * 0.25; tg[U.cheekPuff] = sai * 0.55; tg[U.noseSneerLeft] = tg[U.noseSneerRight] = entra * 0.25;
    if (ajeita) { tg[U.jawOpen] = Math.abs(Math.sin(m * Math.PI * 3)) * 0.28; tg[U.mouthPressLeft] = tg[U.mouthPressRight] = 0.5 * ajeita; tg[U.browDownLeft] = tg[U.browDownRight] = 0.5 * ajeita; tg[U.mouthFunnel] = tg[U.cheekPuff] = 0; }
    pitch = 0.2 - cheio * 0.045 - ajeita * 0.12; roll = d.l * (0.2 + cheio * 0.012); yaw = d.l * 0.1 + ajeita * Math.sin(m * 9) * 0.06; bob = cheio * 0.005; p.sonoSq = cheio * 0.02;
    if (sai > 0.25 && !d.fora) { d.fora = true; puff(p, 1.3); zzz(p, now); } else if (sai === 0) d.fora = false;
  } else if (live) {
    const s = p.me ? -1 : 1, f = face;                  // na minha tela eu me vejo como num espelho
    yaw = f[0] * s; pitch = f[1]; roll = f[2] * s;
    // De tempos em tempos a cabeça desvia da câmera e olha quem está com a palavra; mais vezes e por mais tempo se a fala é longa.
    const other = speaker && speaker !== p && speaker.online ? speaker : null;
    // pausa curta de quem fala não zera a contagem
    if (other && (other.id !== p.ouve || now - (p.ouveFim || 0) > 5000)) { p.ouve = other.id; p.ouveDesde = now; p.olhaAt = now + 1400 + Math.random() * 1400; }
    if (other && now > p.olhaAt) { const longa = now - p.ouveDesde > 9000; p.olhaAte = now + (longa ? 2800 + Math.random() * 2600 : 1500 + Math.random() * 1300); p.olhaAt = p.olhaAte + (longa ? 4800 + Math.random() * 3600 : 7000 + Math.random() * 5000); }
    if (other) p.ouveFim = now;
    const quer = other && now < (p.olhaAte || 0) && p.jaw < 0.2 ? 1 : 0; p.olha = (p.olha || 0) + (quer - (p.olha || 0)) * Math.min(1, dt * 5);
    p.tg0 = p.tg0 || [0, 0]; if (other) { p.tg0[0] = clamp((other.x - p.x) * 0.95, -0.7, 0.7); p.tg0[1] = clamp((p.y - other.y) * 0.55, -0.3, 0.3); }
    const olha = p.olha; yaw += (p.tg0[0] + yaw * 0.25 - yaw) * olha; pitch += (p.tg0[1] + pitch * 0.35 - pitch) * olha;
    daCamera(tg, f, p.me);
    { const s = tg[U.mouthSmileLeft] + tg[U.mouthSmileRight]; if (s > 1.3) { p.sorriu = p.sorriu || now; if (now - p.sorriu > 500 && now - (p.sorriuAt || 0) > 8000) { p.sorriuAt = now; spread(p, 'sorriso'); } } else p.sorriu = 0; }      // sorriso na câmera pega nos outros
    look(tg, f[3] * s * (1 - olha) + clamp((p.tg0[0] - p.yaw) * 1.9, -0.8, 0.8) * olha, f[4] * (1 - olha));
  } else {
    // Câmera desligada: vida própria. Fica quieta a maior parte do tempo; de vez em quando muda o olhar,
    // e a cabeça vai atrás dos olhos com atraso. Quem fala atrai a atenção, cada um no seu tempo.
    const tired = mood === 'cansado' ? clamp((quiet - TIRED_MS) / (SLEEP_MS - TIRED_MS)) : 0;
    const talking = p.jaw > 0.12, other = speaker && speaker !== p ? speaker : null, tv = state.tela && !palco.on && props.tv && !props.tv.solto ? props.tv.g.position : null;
    if ((other ? other.id : null) !== p.attn) {         // alguém começou ou parou de falar: reage daqui a pouco
      p.attn = other ? other.id : null;
      p.gazeUntil = Math.min(p.gazeUntil || 0, now + 220 + Math.random() * (other ? 900 : 1800) * (1 + tired * 2));
      if (other && Math.random() < 0.3) p.exp = { kind: 'brow', at: p.gazeUntil, dur: 900, amp: 0.3 };
    }
    if (p.puxa && now > p.puxa.at) { mira(p, p.puxa.x, p.puxa.y); p.gazeUntil = p.puxa.ate; p.puxa = null; if (dt < 0.09) p.blink = now; }      // algo chamou a atenção
    else if (now > (p.gazeUntil || 0)) {
      const r = Math.random(), vago = (a) => { p.gyaw = (Math.random() - 0.5) * 2 * a * (1 - tired * 0.6); p.gpitch = (Math.random() - 0.45) * 0.26; }, camera = () => { p.gyaw = (Math.random() - 0.5) * 0.08; p.gpitch = (Math.random() - 0.5) * 0.05; };
      let hold = 1800 + Math.random() * 3800;
      if (talking) {
        // Quem fala olha para as pessoas: desvia o olhar ao começar (pensando), depois vai de um ouvinte a outro, com
        // preferência por quem falou antes, e de vez em quando encara quem assiste.
        const outros = [...people.values()].filter((o) => o !== p && o.online && o.x !== undefined), comeco = now - (p.phrase || 0) < 450 && (p.phrase || 0) - (p.fimFrase || 0) > 1500;
        if (comeco && r < 0.55) { p.gyaw = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.2); p.gpitch = -0.08 - Math.random() * 0.1; p.fita = null; hold = 450 + Math.random() * 450; }
        else if (tv && r < (state.big ? 0.62 : 0.4)) { mira(p, tv.x, tv.y + (state.big ? TV_H / 2 : 0.15) * (props.tv.size || 1)); p.fita = null; hold = 1500 + Math.random() * 2500; }
        else if (outros.length && r < 0.8) { const a = papo.antes && papo.antes !== p && papo.antes.online && papo.antes.x !== undefined && Math.random() < 0.55 ? papo.antes : sorteio(outros); mira(p, a.x, a.y); p.fita = a.id; hold = 1500 + Math.random() * 2300; if (!a.live && (a.jaw || 0) < 0.12 && Math.random() < 0.8) a.puxa = { x: p.x, y: p.y, at: now + 200 + Math.random() * 400, ate: now + hold + 600 }; }
        else if (r < 0.9) { p.gyaw = (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.2); p.gpitch = -0.05 - Math.random() * 0.1; p.fita = null; hold = 500 + Math.random() * 800; }      // quem fala desvia o olhar para pensar, bem mais do que quem ouve
        else { camera(); p.fita = null; hold = 1200 + Math.random() * 1600; }
      } else if (other) {
        const comigo = other.fita === p.id, mais = other.fita && other.fita !== p.id ? people.get(other.fita) : null;
        if (r < (comigo ? 0.96 : tv ? (state.big ? 0.3 : 0.5) : 0.8)) { mira(p, other.x, other.y); hold = 2500 + Math.random() * 4500; }
        else if (tv && r < (state.big ? 0.95 : 0.88)) { mira(p, tv.x, tv.y + (state.big ? TV_H / 2 : 0.15) * (props.tv.size || 1)); hold = 1500 + Math.random() * 2200; }
        else if (mais && mais.x !== undefined && r < 0.92) { mira(p, mais.x, mais.y); hold = 700 + Math.random() * 900; }      // segue o olhar de quem fala
        else { vago(0.5); hold = 700 + Math.random() * 1100; }
      } else {
        const outros = acordados(now, p);
        if (tv && r < (state.big ? 0.88 : 0.6)) { mira(p, tv.x, tv.y + (state.big ? TV_H / 2 : 0.15) * (props.tv.size || 1)); hold = 2500 + Math.random() * 4000; }
        else if (r < 0.3) camera();
        else if (outros.length && r < 0.52) { const a = sorteio(outros); mira(p, a.x, a.y); hold = 900 + Math.random() * 1500; }      // no silêncio os olhares se cruzam
        else vago(0.5);
      }
      p.gazeUntil = now + hold * (1 + tired * 1.5);
      if (dt < 0.09 && Math.random() < clamp(0.05 + (Math.abs((p.gyaw || 0) - p.yaw) + Math.abs((p.gpitch || 0) - p.pitch)) * 1.1, 0, 0.8)) p.blink = now;          // quanto maior a virada do olhar, mais certo que vem junto uma piscada
    }
    // Quem fala está olhando para mim: fico atento, de sobrancelha um pouco erguida e a cabeça de lado.
    p.atento = (p.atento || 0) + ((other && other.fita === p.id && !talking ? 1 : 0) - (p.atento || 0)) * Math.min(1, dt * 3);
    // Fala comprida sem pausa: de longe em longe quem ouve dá sinal de que está acompanhando.
    if (other && !talking && !tired && now - (p.ultBC || 0) > 11000 && now - (other.phrase || now) > 7000 && Math.random() < dt * 0.25) { p.ultBC = now; emote(p, 'aceno', 0.4 + Math.random() * 0.3, 0, 0, true); }
    prosody(p, tg, now);
    // Piscar: em conversa se pisca mais do que parado, e quem fala mais do que quem ouve. Cada piscada tem o seu tamanho
    // (a maioria perto de 200 ms, uma ou outra lenta, algumas pela metade), um olho chega um fio antes do outro, e a
    // pálpebra fecha num estalo e abre devagar. Piscada perdida (aba parada) não vira olho fechado.
    if (now > p.blinkAt) { if (now - p.blinkAt < 250) p.blink = now; const r = Math.random(); p.blinkAt = now + (r < 0.12 ? 320 : talking ? 2100 + Math.random() * 3300 : other ? 2700 + Math.random() * 4200 : 3400 + Math.random() * 5600) * (1 + tired); }
    if (p.blink !== p.blinkVisto) { p.blinkVisto = p.blink; p.blinkAt = Math.max(p.blinkAt, now + 1700); const r = Math.random(); p.blinkK = p.blinkLonga ? 2.6 : r < 0.1 ? 1.7 : 0.85 + Math.random() * 0.4; p.blinkAlt = !p.blinkLonga && r > 0.88 ? 0.55 : 1; p.blinkLonga = false; p.blinkOlho = Math.random() < 0.5 ? 14 : -14; }
    const tampa = (pb) => { const k = p.blinkK || 1; pb /= k; return (pb < 0 || pb > 260 ? 0 : pb < 60 ? pb / 60 : pb < 100 ? 1 : 1 - (pb - 100) / 160) * (p.blinkAlt || 1); };
    let lid = tampa(now - p.blink), lidD = tampa(now - p.blink - (p.blinkOlho || 0));
    if (now < (p.semPiscar || 0)) lid = lidD = 0;      // de olho arregalado não se pisca
    // o olho nunca fica parado: pequenos saltos em volta do que está olhando
    if (now > (p.saltoAt || 0)) { p.saltoAt = now + 350 + Math.random() * 1300; p.sx = (Math.random() - 0.5) * 0.09; p.sy = (Math.random() - 0.5) * 0.06; }
    yaw = (p.gyaw || 0) * 0.62 + Math.sin(t * 0.11) * 0.02;
    pitch = (p.gpitch || 0) * 0.6 + Math.sin(t * 0.087 + 1) * 0.015;
    roll = Math.sin(t * 0.071 + 4) * 0.02 - yaw * 0.08 + (p.atento || 0) * 0.06 * (p.lado || 1);
    look(tg, clamp(((p.gyaw || 0) - p.yaw) * 1.9 + p.sx, -0.8, 0.8), clamp((p.pitch - (p.gpitch || 0)) * 1.9 + p.sy, -0.6, 0.6));
    if (p.atento > 0.02) { tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], p.atento * 0.22); tg[U.eyeWideLeft] = tg[U.eyeWideRight] = Math.max(tg[U.eyeWideLeft], p.atento * 0.15); }
    const modo = (JEITO[p.dressed] || JEITO.t1).modo; for (const n in modo) if (tg[U[n]] < modo[n]) tg[U[n]] = modo[n] * (1 - tired);
    // Uma expressão pequena de vez em quando, diferente a cada vez.
    if (!p.expAt) p.expAt = now + 9000 + Math.random() * 30000;
    if (now > p.expAt && !tired) { p.exp = { kind: ['brow', 'smile', 'press', 'squint', 'smile', 'frown', 'sneer', 'puff'][Math.floor(Math.random() * 8)], at: now, dur: 1400 + Math.random() * 1800, amp: 0.3 + Math.random() * 0.3 }; p.expAt = now + 8000 + Math.random() * 18000; }
    if (p.exp) {
      const e = (now - p.exp.at) / p.exp.dur;
      if (e > 1) p.exp = null;
      else if (e > 0) {
        const a = Math.sin(e * Math.PI) ** 0.7 * p.exp.amp;
        if (p.exp.kind === 'brow') tg[U.browInnerUp] = tg[U.browOuterUpLeft] = tg[U.browOuterUpRight] = a * 1.3;
        else if (p.exp.kind === 'smile') { tg[U.mouthSmileLeft] = tg[U.mouthSmileRight] = a; tg[U.cheekSquintLeft] = tg[U.cheekSquintRight] = a * 0.5; }
        else if (p.exp.kind === 'press') tg[U.mouthPressLeft] = tg[U.mouthPressRight] = a * 2.2;
        else if (p.exp.kind === 'frown') { tg[U.mouthFrownLeft] = tg[U.mouthFrownRight] = a * 1.6; tg[U.browInnerUp] = a; }
        else if (p.exp.kind === 'sneer') { tg[U.noseSneerLeft] = a * 2.2; tg[U.mouthUpperUpLeft] = a; tg[U.browDownLeft] = a * 1.2; }
        else if (p.exp.kind === 'puff') { tg[U.cheekPuff] = a * 2.4; tg[U.mouthPucker] = a * 0.8; }
        else { tg[U.browDownLeft] = tg[U.browDownRight] = a; lid = Math.max(lid, a * 0.5); }
      }
    }
    if (tired) {
      lid = Math.max(lid, 0.3 + tired * 0.35);
      pitch += tired * 0.1;
      // Pescando: a cabeça vai caindo devagar e volta num susto.
      const cycle = 9000 - tired * 3000, ph = ((now + p.seed * 1000) % cycle) / cycle;
      if (tired > 0.35 && ph > 0.45) { const d = (ph - 0.45) / 0.55; const fall = d < 0.9 ? d / 0.9 : 1 - (d - 0.9) / 0.1; pitch += fall * 0.24 * tired; lid = Math.max(lid, 0.5 + fall * 0.5); if (d > 0.9) tg[U.eyeWideLeft] = tg[U.eyeWideRight] = 0.6; }
      if (!p.yawnAt) p.yawnAt = now + 30000 + Math.random() * 50000;
      const y = (now - p.yawnAt) / 3200;
      if (y > 1) p.yawnAt = 0;
      else if (y > 0) { const a = Math.sin(y * Math.PI); tg[U.jawOpen] = a * 0.8; tg[U.mouthFunnel] = a * 0.35; lid = Math.max(lid, a); pitch -= a * 0.1; tg[U.browInnerUp] = a * 0.4; }
    } else p.yawnAt = 0;
    { const base = tampa(now - p.blink); tg[U.eyeBlinkLeft] = lid; tg[U.eyeBlinkRight] = lid > base + 1e-3 ? Math.max(lid, lidD) : lidD; }
    { const b = Math.max(tampa(now - p.blink), 0); if (b > 0.05) { tg[U.cheekSquintLeft] = Math.max(tg[U.cheekSquintLeft], b * 0.16); tg[U.cheekSquintRight] = Math.max(tg[U.cheekSquintRight], b * 0.16); tg[U.browDownLeft] = Math.max(tg[U.browDownLeft], b * 0.07); tg[U.browDownRight] = Math.max(tg[U.browDownRight], b * 0.07); } }      // a piscada puxa um nada a bochecha e a sobrancelha
  }
  // Acabou de entrar: olhos arregalados, duas piscadas, e olha para os lados.
  if (p.wake && now - p.wake < 2600) {
    const w = now - p.wake, a = clamp(1 - w / 900);
    tg[U.eyeWideLeft] = tg[U.eyeWideRight] = Math.max(tg[U.eyeWideLeft], a); tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], a * 0.7);
    if ((w > 950 && w < 1080) || (w > 1250 && w < 1380)) tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = 1;
    if (!live && mood === 'on') { p.gyaw = w < 1500 ? 0 : w < 2050 ? -0.4 : 0.4; p.gpitch = 0; p.gazeUntil = Math.max(p.gazeUntil || 0, p.wake + 2600); }
  }
  p.live = live;
  sentir(p, tg, now, t); if (mood !== 'sono') groove(p, tg, now, dt, mood === 'on' && !live && !(p.canta > 0.08));
  // A máscara do olho é uma peça só. Sobrancelha que sobe abre a pálpebra; sobrancelha que desce aperta o olho; sorriso largo
  // levanta a bochecha e a pálpebra de baixo. (Com a câmera ligada o rosto já chega assim; aqui é só para o que o app inventa.)
  if (!live) for (const s of ['Left', 'Right']) { const sobe = Math.max(tg[U.browInnerUp], tg[U['browOuterUp' + s]]), desce = tg[U['browDown' + s]], ri = tg[U['mouthSmile' + s]];
    tg[U['eyeWide' + s]] = Math.max(tg[U['eyeWide' + s]], Math.max(0, sobe - 0.25) * 0.3 * (1 - desce)); tg[U['eyeSquint' + s]] = Math.max(tg[U['eyeSquint' + s]], desce * 0.3, Math.max(0, ri - 0.45) * 0.45); tg[U['cheekSquint' + s]] = Math.max(tg[U['cheekSquint' + s]], Math.max(0, ri - 0.3) * 0.5); }
  // pálpebra acompanha o olho: para cima abre, para baixo desce junto
  const cima = tg[U.eyeLookUpLeft], baixo = tg[U.eyeLookDownLeft]; for (const s of ['Left', 'Right']) { tg[U['eyeWide' + s]] = Math.max(tg[U['eyeWide' + s]], cima * 0.3); tg[U['eyeBlink' + s]] = Math.max(tg[U['eyeBlink' + s]], baixo * 0.35); }
  // A boca é da voz. Nas sílabas fortes a cabeça acena de leve e as sobrancelhas sobem.
  if (p.online) articular(tg, p.v, p.jaw);
  if (p.online && p.dubla && p.jaw < 0.3) dublar(p, tg, now, t, dt); else p.canta = 0;
  if (p.jaw > 0 && !live) { const hit = clamp((p.jaw - 0.55) * 2.2), q = p.quente || 0; pitch += hit * (0.05 + q * 0.06); roll += hit * (p.skew || 0) * (0.1 + q * 0.2); yaw += (p.skew || 0) * hit * 0.08; tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], hit * 0.35); }
  // pálpebra fechando e olho apertado somam: juntos não passam de um olho fechado, senão o globo fura a pele
  for (const s of ['Left', 'Right']) { const b = U['eyeBlink' + s], q = U['eyeSquint' + s], w = U['eyeWide' + s]; tg[b] = Math.min(1, tg[b]); tg[q] = Math.min(tg[q], Math.max(0, 0.95 - tg[b])); tg[w] *= 1 - tg[b]; if (tg[b] + tg[q] > 0.8) tg[U['cheekSquint' + s]] = Math.min(tg[U['cheekSquint' + s]], 0.45); }
  if (p.extras) { tg[U.cuca] *= lookOf(p.head).t ? 0.15 : 1; if (lookOf(p.head).e) tg[U.olhao] *= 0.5; }                 // chapéu não estica
  const neutro = (JEITO[p.dressed] || JEITO.t1).neutro; for (const n in neutro) tg[U[n]] += neutro[n] * (1 - Math.min(1, tg[U.browDownLeft]));
  // Nos modelos a sobrancelha anda pouco, e a ponta de fora mais que a de dentro; o ganho dá curso de verdade e faz a de dentro mandar.
  for (let i = 0; i < USED.length; i++) p.meta[i] = Math.min(LIMITE[i], tg[i]) * (p.pintada ? 1 + (GAIN[i] - 1) * 0.15 : GAIN[i]);
  molas(p.cur, p.vel, p.meta, dt);
  // Forma zerada nem é calculada pela placa: arredondar os restinhos para zero poupa trabalho.
  for (const mesh of p.meshes) { const map = mesh.userData.map, inf = mesh.morphTargetInfluences; for (let i = 0; i < map.length; i++) if (map[i] >= 0) { const v = p.cur[i]; inf[map[i]] = v < 0.004 && (v > -0.004 || !/olhao|bocao|queixo|cuca/.test(USED[i])) ? 0 : v; } }
  if (p.tongue) { const fora = clamp(p.cur[U.tongueOut] * 1.3), inn = 1 - fora, h = p.tongue.userData.home; p.tongue.position.set(h.x, h.y - 0.003 - inn * 0.011 + fora * LINGUA.y, h.z - 0.005 - inn * 0.016 + fora * LINGUA.z); p.tongue.material.color.setRGB(0.13 + fora * 0.69, 0.115 + fora * 0.5, 0.115 + fora * 0.52); }
  if (p.force) for (const mesh of p.meshes) for (const k in p.force) { const i = mesh.morphTargetDictionary[k]; if (i !== undefined) mesh.morphTargetInfluences[i] = p.force[k]; }
  // cor da pele: ruboriza, empalidece, fica verde. Entra em meio segundo, como sangue subindo.
  const kc = Math.min(1, dt * 3.5); for (let i = 0; i < 3; i++) p.cor[i] += (p.alvoCor[i] - p.cor[i]) * kc; if (p.peles) for (const m of p.peles) m.color.copy(m.userData.base).multiply(corT.setRGB(p.cor[0], p.cor[1], p.cor[2]));
  p.ferve += (p.alvoFerve - p.ferve) * kc; p.tinge = (p.tinge || 0) + ((p.agua ? p.agua[1] : 0) - (p.tinge || 0)) * kc; if (p.agua) (p.aguaCor || (p.aguaCor = new THREE.Color())).setRGB(...p.agua[0]);
  if (p.solta && Math.random() < p.solta * dt * 30) puff(p, 0.7 + Math.random() * 1.2);
  if (p.ferve > 0.05 && Math.random() < p.ferve * dt * 26) puff(p, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 0.24, -0.27, (Math.random() - 0.5) * 0.2);
  if (p.lagrima && Math.random() < p.lagrima * dt * 30) puff(p, 0.45 + Math.random() * 0.4, (Math.random() < 0.5 ? -1 : 1) * (0.034 + Math.random() * 0.006), -0.118, 0.1);
  p.yaw = p.my.ir(clamp(yaw, -0.9, 0.9), dt); p.pitch = p.mp.ir(clamp(pitch, -0.45, 0.5), dt); p.roll = p.mr.ir(clamp(roll, -0.4, 0.4), dt);
  const hb = p.mb.ir(H.bob, dt), sq = p.ms.ir(H.sq + (p.sonoSq || 0), dt); for (const n of ['yaw', 'pitch', 'roll']) p['h' + n] = (p['h' + n] || 0) + (H[n] - (p['h' + n] || 0)) * Math.min(1, dt * 22);
  p.pivot.rotation.set(p.pitch + p.hpitch, p.yaw + p.hyaw, p.roll + p.hroll, 'YXZ'); p.pivot.position.y = -0.2375 + bob + hb; p.pivot.scale.set(1.11 * (1 - sq * 0.55), 1.075 * (1 + sq), 1.11 * (1 - sq * 0.55));      // a água aumenta o que está dentro dela, mais na largura
  for (const o of p.meshes) if (o.material.userData.pisca) { const D = o.morphTargetDictionary, w = o.morphTargetInfluences; o.material.userData.pisca.value.set(w[D.eyeBlinkLeft] || 0, w[D.eyeBlinkRight] || 0); }
  if (p.lab) andaBigode(p); if (p.fios && p.fios.material.userData.cuca && p.anchors) { const m = p.meshes.find((o) => o.morphTargetDictionary.cuca !== undefined); p.fios.material.userData.cuca.value.set(p.anchors.cx, p.anchors.eyeY, p.anchors.cz, m ? m.morphTargetInfluences[m.morphTargetDictionary.cuca] : 0); }
  p.pivot.updateMatrixWorld(true);
  p.clip.set(euler0, -(NECK + 0.24)).applyMatrix4(mat4.copy(p.pivot.matrixWorld));
  if (p.model && p.teethY !== null && p.teethY !== undefined) p.teethClip.set(euler0, -(p.teethY - 0.0006)).applyMatrix4(mat4.copy(p.model.matrixWorld));

  // Bolhas ao falar.
  if (p.jaw > 0.3 && Math.random() < dt * 5) puff(p, 0.5 + Math.random() * 1.1);
  if (p.zs) for (const s of p.zs) { const e = (now - s.userData.t0) / 3000, l = p.dorme ? p.dorme.l : 1; s.visible = e < 1 && mood === 'sono'; if (!s.visible) continue; s.position.set(l * (0.045 + e * 0.07) + Math.sin(e * 7) * 0.008, -0.07 + e * 0.2, 0.14); s.scale.setScalar(0.03 + e * 0.045); s.material.opacity = Math.sin(Math.min(1, e * 1.15) * Math.PI) * 0.95; s.material.rotation = -l * 0.25; }
  if (mood !== 'sono') p.sonoSq = 0;
  for (const b of p.bubbles) if (b.userData.life > 0) { b.userData.life -= dt * 0.55; b.position.y += dt * 0.19; b.position.x += Math.sin(now / 130 + b.position.y * 40) * dt * 0.02; if (b.userData.life <= 0 || b.position.y > 0.1) { b.userData.life = 0; b.visible = false; } }

  // Poeira e água velha, pelo tempo fora.
  const days = p.online || p.lobby ? 0 : (Date.now() - p.since) / DAY;
  p.dustMat.opacity = clamp((days - DUST_FROM) / (DUST_FULL - DUST_FROM)) * 0.85;
  const old = clamp((days - YELLOW_FROM) / (YELLOW_FULL - YELLOW_FROM));
  // A luz do pote conta o estado: acesa para quem está na chamada, pulsando com a voz, quase apagada para quem saiu.
  const L = p.liquid.uniforms, speaking = Math.max(p.jaw, p.canta || 0) > 0.12, mutedNow = p.online && !(p.track || p.fake);
  L.uTint.value.copy(p.water).lerp(STALE, old); L.uGlow.value.copy(p.glow).lerp(STALE_GLOW, old); if (!p.online && !p.lobby) L.uGlow.value.lerp(SONO, 0.55 * (1 - old)); if (p.tinge > 0.01) { L.uGlow.value.lerp(p.aguaCor, p.tinge); L.uTint.value.lerp(p.aguaCor, p.tinge); }
  const want = p.online ? 1 + (speaking ? 0.1 + p.jaw * 0.22 : 0) : p.lobby ? (p.me ? 0.85 : 0.5) : 0.24 + Math.sin(t * 1.4 + p.seed * 5) * 0.07 + old * 0.1;      // quem saiu dorme com a luz de cabeceira
  const stage = directing() && p.online && speaker ? (speaker === p ? 1.1 : 0.78) : 1;       // luz de palco no programa
  p.lit = p.lit === undefined ? want : p.lit + (want * stage - p.lit) * Math.min(1, dt * 7);
  L.uLight.value = p.lit * CL.agua;
  p.jarU.value.copy(L.uGlow.value).multiplyScalar(0.22 * Math.min(p.lit, 1.1) * CL.agua);      // a voz pulsa no líquido, não estoura o rosto
  p.shadeU.value.set(p.online || (p.lobby && p.me) ? 1 : p.lobby ? 0.8 : 0.45, p.online || (p.lobby && p.me) ? 1 : p.lobby ? 0.8 : 0.5);
  p.padMat.color.copy(L.uGlow.value).multiplyScalar(0.42 * p.lit);
  p.poolMat.color.copy(L.uGlow.value).multiplyScalar(0.16 * p.lit * CL.poca); p.fundo.visible = opcao('agua') && !!agua.rt; if (p.fios && p.fios.visible) densidade(p.fios, camera.position.distanceTo(p.jar.position)); if (p.presos && p.presos.visible) { densidade(p.presos, camera.position.distanceTo(p.jar.position)); p.presos.userData.anda(); }
  { const u = p.poolMat.uniforms.uLim.value, py = p.jar.position.y - 0.385 * p.jar.scale.x, host = pulp && pulp.g.visible && people.get(state.host) === p; let meia = 0; for (const b of moveis) if (Math.abs(b.position.y - py) < 0.03) meia = b.userData.meia;      // a luz só existe em cima do tampo; no degrau do anfitrião e na estante, só rente ao pote
    if (host || !meia) u.set(99, -99, 99, host ? 0.27 : 0.24); else u.set(meia, -0.39, 0.31, 0.7); }
  p.meniscoMat.color.copy(L.uGlow.value).lerp(WHITE, 0.35).multiplyScalar(0.06 + 0.24 * p.lit); p.fizz.visible = p.online && !calm;
  p.plateMat.emissive.copy(p.glow).lerp(WHITE, 0.55).multiplyScalar(p.online ? (speaking ? 1.5 : 0.85) : p.lobby ? 0.5 : 0.14);
  if (!p.online) p.ringMat.color.setRGB(0.012, 0.02, 0.018);
  else if (mutedNow) p.ringMat.color.setRGB(2.4, 0.22, 0.16);
  else if (speaking) p.ringMat.color.copy(p.glow).lerp(WHITE, 0.35).multiplyScalar(2.2 + p.jaw * 1.4);
  else p.ringMat.color.copy(p.glow).multiplyScalar(1.15);

  // Tempo discreto embaixo do nome.
  let text = '';
  if (p.lobby) text = '';
  else if (!p.online) text = 'fora há ' + (Date.now() - p.since < 60e3 ? 'instantes' : span(Date.now() - p.since));
  // na conversa, o silêncio se vê na cara (cansa, boceja, dorme); o textinho caía em cima do painel
  if (!p.online && p.et) pintaEtiqueta(p, p.me ? '' : p.lobby ? 'no site' : p.since ? text : 'fora');
  if (!p.online) text = '';      // o tempo de quem saiu está gravado na prateleira
  if (text !== p.shown) { p.shown = text; p.time.textContent = text; }
  p.label.classList.toggle('fala', p.jaw > 0.12);
}
const euler0 = new THREE.Vector3(0, 1, 0);
function look(tg, x, y) {       // x: para a direita de quem olha a tela; y: para cima
  const r = Math.max(0, x), l = Math.max(0, -x);
  tg[U.eyeLookOutLeft] = r; tg[U.eyeLookInRight] = r; tg[U.eyeLookInLeft] = l; tg[U.eyeLookOutRight] = l;
  tg[U.eyeLookUpLeft] = tg[U.eyeLookUpRight] = Math.max(0, y); tg[U.eyeLookDownLeft] = tg[U.eyeLookDownRight] = Math.max(0, -y);
}
let quadroN = 0, floor = null, floorAt = 0, focusOn = false, focusK = 0;
const lookV = new THREE.Vector3(), focusV = new THREE.Vector3();
const WHITE = new THREE.Color(0xffffff); const MORNO = new THREE.Color(0xffe6c8);
function draw(now) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000 || 0.016); lastDraw = now;
  viver(now, dt);
  const t = now / 1000, kit = parts().kit;
  kit.time.value = t;
  animateProps(now, dt);
  desenhar(now, dt, t, kit);
}
// Tudo o que é comportamento (quem fala, quem ouve, cada rosto), sem desenhar nada.
function viver(now, dt) {
  // Quem está com a palavra: o mais alto, e continua sendo por um instante depois de parar (pausas entre frases).
  let loud = null;
  const voz = (p) => ((p.jaw || 0) > 0.12 ? p.jaw + 1 : (p.canta || 0) * 0.5);      // quem fala de verdade passa na frente de quem dubla
  for (const p of people.values()) if (p.online && voz(p) > 0.12 && (!loud || voz(p) > voz(loud))) loud = p;
  if (loud) { if (!floor || floor === loud || voz(loud) > voz(floor) + 0.25) floor = loud; floorAt = now; }
  else if (floor && (now - floorAt > 1400 || !people.has(floor.id))) floor = null;
  if (show.vez) { const q = people.get(show.vez); if (q && q.online) { floor = q; floorAt = now; } }      // no debate, a palavra é de quem está na vez
  conversa(now);
  // Cabeça dormindo ou fora da chamada mexe pouco: atualiza um quadro a cada três.
  let nq = quadroN = (quadroN + 1) % 3; for (const p of people.values()) { const folga = !p.online && p.model && !p.wake && p.vel; if (folga && (nq = (nq + 1) % 3)) { p.sobra = (p.sobra || 0) + dt; continue; } animate(p, now, Math.min(0.1, dt + (p.sobra || 0)), floor); p.sobra = 0; }
  bocejar(now);
}
// Potes em trânsito: os que só trocam de lugar deslizam; os que vão da estante para o sofá (ou voltam) são levados pelo braço.
function moverPotes(now, dt) {
  let levando = null;
  for (const p of people.values()) {
    const m = p.mv; if (!m) continue; const u = (now - m.t0) / m.dur; if (u < 0) { if (m.braco && !levando) levando = { p, u: 0, s: m.de[3] }; continue; }
    if (u >= 1) { p.jar.position.set(m.para[0], m.para[1], m.para[2]); p.jar.scale.setScalar(m.para[3]); p.mv = null; continue; }
    let k = u * u * (3 - 2 * u), sobe = 0, frente = 0;
    if (m.braco) { const q = Math.min(1, Math.max(0, (u - 0.24) / 0.56)); k = q * q * (3 - 2 * q); sobe = Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.16) / 0.74))) * 1.7) * 0.32; frente = Math.sin(Math.PI * k) * 0.3; if (!levando || levando.u === 0) levando = { p, u, s: m.de[3] + (m.para[3] - m.de[3]) * k }; }
    p.jar.position.set(m.de[0] + (m.para[0] - m.de[0]) * k, m.de[1] + (m.para[1] - m.de[1]) * k + sobe, m.de[2] + (m.para[2] - m.de[2]) * k + frente); p.jar.scale.setScalar(m.de[3] + (m.para[3] - m.de[3]) * k);
  }
  if (studio && studio.braco) studio.braco(dt, levando ? { x: levando.p.jar.position.x, y: levando.p.jar.position.y + 0.238 * levando.s, z: levando.p.jar.position.z, pega: levando.u > 0.13 && levando.u < 0.9 } : null);
}
function desenhar(now, dt, t, kit) {
  moverPotes(now, dt);
  if (posto) {      // ao entrar, as pílulas se recolhem e o braço vem buscar o pote na estante
    const q1 = noSaguao || now - saiuAt < 700 ? 1 : 0; postoK += (q1 - postoK) * Math.min(1, dt * 7); if (Math.abs(q1 - postoK) < 0.004) postoK = q1;
    posto.g.visible = postoK > 0.01 && !state.big; posto.g.scale.y = Math.max(0.001, postoK); if (posto.g.visible) posto.anda(now, t);
  }
  andaBarra(now, dt);
  if (caos) caos.update(now, dt, show, intro, shot, !!(floor && floor.online && (floor.jaw || 0) > 0.12));
  if (directing()) direct(now);
  else {
    // Fora do programa a câmera respira de leve e acompanha um pouco o mouse: dá profundidade entre o móvel e a floresta.
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.5); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.5);
    const k = calm ? 0 : 1, sx = mouse.x * 0.11 * k, sy = -mouse.y * 0.05 * k;      // só o mouse move a câmera: um balanço sozinho, de menos de um pixel por quadro, fazia toda borda fina cintilar
    let wp = wide.pos, wl = wide.look;
    if (desliza) {                                      // a TV vem para o meio (ou volta) e os potes abrem espaço: tudo escorrega junto, câmera inclusive
      const u = Math.min(1, (now - desliza.t0) / 950), e = u * u * (3 - 2 * u);
      wp = deslizaP.lerpVectors(desliza.cam, wide.pos, e); wl = deslizaL.lerpVectors(desliza.look, wide.look, e);
      const tvp = props.tv; if (tvp && !tvp.solto) { tvp.g.position.set(desliza.tv.x + (tvp.g.userData.bx - desliza.tv.x) * e, desliza.tv.y + (tvp.baseY - desliza.tv.y) * e, tvp.g.userData.bz + Math.sin(Math.PI * e) * 0.3); tvp.g.scale.setScalar(desliza.tvS + ((tvp.size || 1) - desliza.tvS) * e); }
      if (u >= 1) { desliza = null; if (host) host.classList.remove('deslizando'); project(); }
    }
    camera.position.set(wp.x + sx, wp.y + sy, wp.z); lookV.set(wl.x + sx * 0.25, wl.y + sy * 0.25, 0);
    // No camarim a câmera chega perto do meu pote, com a cabeça na parte de cima da tela (o painel fica embaixo).
    const mine = people.get('me'); focusK += ((focusOn && mine && mine.x !== undefined ? 1 : 0) - focusK) * Math.min(1, dt * 5);
    if (focusK > 0.002 && mine) { const e = focusK * focusK * (3 - 2 * focusK); const v = mine.vai || [0, 0, 0, 1], q = v[3]; camera.position.lerp(focusV.set(mine.x + 0.32 * q, mine.y - 0.25 * q, v[2] + 2.25 * q), e); lookV.lerp(focusV.set(mine.x, mine.y - 0.36 * q, v[2]), e); }
    camera.lookAt(lookV);
    if (k) project();
  }
  if (now < shakeUntil && !calm) { const s = shakeAmp * (shakeUntil - now) / 500; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  if (flash.w > 0.003) flash.w *= Math.pow(0.02, dt); else flash.w = 0;
  if (post.finish) post.finish.uniforms.uFlash.value.copy(flash);
  if (debug.cam) { camera.position.set(debug.cam[0], debug.cam[1], debug.cam[2]); camera.lookAt(debug.cam[3], debug.cam[4], debug.cam[5]); }
  camera.updateMatrixWorld();
  upU.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  camera.updateMatrixWorld(); andaClima(dt);
  if (post.finish) post.finish.uniforms.uFade.value = clamp((now - startedAt - 250) / 1400);      // a cena abre saindo do escuro
  const live = show.on && !show.brk, L = lights, forte = quality > 0;
  // Jogo de luz: o geral fica baixo e quem desenha a cena são fontes com lugar certo, com a cor e a força do clima (clima.js).
  // L.a é o sol que entra pela janela (com a sombra do caixilho), L.b a luminária da mesa, L.canhao acompanha de leve quem
  // fala, e o contraluz recorta as cabeças. No modo Leve não há refletores, então o geral compensa.
  const closeUp = clamp(1.6 / Math.max(0.8, camera.position.z) - 0.15);                 // 0 no plano aberto, 1 no close
  L.hemi.intensity = CL.hemi.k * (forte ? 1 : 3.5) * (show.brk ? 0.6 : 1); L.hemi.color.setRGB(...CL.hemi.ceu); L.hemi.groundColor.setRGB(...CL.hemi.chao);
  L.key.color.setRGB(...CL.frente.cor); L.key.intensity = CL.frente.k * (forte ? 1 : 4.6) * (live ? 1.08 : show.brk ? 0.4 : 1) * (1 - 0.38 * closeUp);   // de perto a mesma luz estouraria a pele
  L.rim.color.setRGB(...CL.contra.cor); L.rim.position.set(...CL.contra.pos); L.rim.intensity = CL.contra.k * (forte ? 1 : 0.55);
  L.fill.color.setRGB(...CL.enche.cor); L.fill.position.set(...CL.enche.pos); L.fill.intensity = CL.enche.k * (forte ? 1 : 2);
  // Programa no ar: o cenário escurece e a luz se concentra em quem está na conversa.
  { const k = L.k += ((live ? 1 : 0) - L.k) * Math.min(1, dt * 2.2), on = [...people.values()].filter((p) => p.online && p.x !== undefined);
    if (on.length) { const xs = on.map((p) => p.x), yy = on.map((p) => p.y), gx = (Math.max(...xs) + Math.min(...xs)) / 2, gy = (Math.max(...yy) + Math.min(...yy)) / 2 - 0.12, r = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...yy) - Math.min(...yy)) / 2 + 0.38; if (L.k < 0.02) { L.g.set(gx, gy, 0); L.raio = r; } else { L.g.x += (gx - L.g.x) * Math.min(1, dt * 3); L.g.y += (gy - L.g.y) * Math.min(1, dt * 3); L.raio += (r - L.raio) * Math.min(1, dt * 3); } }
    const quem = floor && floor.online && floor.x !== undefined ? floor : null; L.q.x += ((quem ? quem.x : L.g.x) - L.q.x) * Math.min(1, dt * 4); L.q.y += ((quem ? quem.y - 0.1 : L.g.y) - L.q.y) * Math.min(1, dt * 4);
    L.hemi.intensity *= 1 + (quality ? 0.9 : -0.35) * k; L.key.intensity *= 1 + (quality ? 1.2 : -0.25) * k; L.fill.intensity *= 1 + 1.2 * k; L.rim.intensity *= 1 - 0.27 * k;      // no programa valem as medidas de antes
    for (const s of [L.a, L.b]) { s.position.set(L.g.x + Math.sign(s.position.x - L.g.x || 1) * 2.2, L.g.y + 2.5, 3.4); s.target.position.copy(L.g); s.angle = Math.min(0.6, Math.atan(L.raio / 4.6) + 0.035); s.intensity = (s === L.a ? 62 : 34) * k * (1 - 0.42 * closeUp); }
    { const f = 1 - k, a = L.a, b = L.b, m = quality ? 1 : 0;
      const S = CL.sol, longe = Math.hypot(...S.pos); a.position.lerp(luzV.set(L.g.x + S.pos[0], L.g.y + S.pos[1], S.pos[2]), f); a.target.position.lerp(luzV.set(L.g.x + 0.1, L.g.y - 0.12 - S.baixo, 0), f); a.angle += (Math.min(0.62, Math.atan((L.raio + S.abre) / longe)) - a.angle) * f; a.color.setRGB(1 + (S.cor[0] - 1) * f, 0.875 + (S.cor[1] - 0.875) * f, 0.7 + (S.cor[2] - 0.7) * f); a.shadow.radius = 5 + (S.macio - 5) * f; a.intensity += S.k * f * m * (1 - 0.5 * closeUp) * (show.brk ? 0.3 : 1); a.map = k > 0.5 || !CL.fachos ? cookies().liso : cookies().janela;
      const my = props.radio ? props.radio.g.position.y : L.g.y - 1; b.position.lerp(luzV.set(0.5, my + 1.7, 2.1), f); b.target.position.lerp(luzV.set(0, my, 0.05), f); b.angle += (0.5 - b.angle) * f; b.color.setRGB(0.84 + 0.16 * f, 0.9 - 0.12 * f, 1 - 0.5 * f); b.intensity += (state.big ? 2 : 1.6) * CL.mesa * f * m; }
    L.canhao.position.set(L.g.x * 0.5 + 0.3, L.g.y + 2.2, 3.6); L.canhao.target.position.copy(L.q); L.canhao.angle = 0.085 + 0.02 * (1 - k); L.canhao.intensity += ((quem ? (46 * k + 42 * (1 - k)) * (1 - 0.55 * closeUp) : 0) - L.canhao.intensity) * Math.min(1, dt * 5);
    if (post.finish) post.finish.uniforms.uVignette.value = CL.tom.vinheta + 0.18 * k;
    for (const f of L.fachos) { f.visible = k > 0.02 && !calm && quality >= 2; if (!f.visible) continue; const u = f.userData; f.position.set(L.g.x + u.lado * (L.raio + 0.55), L.g.y + 0.92, -0.42); f.rotation.z = -u.lado * 0.6 + Math.sin(t * 0.33 + u.i * 1.9) * 0.16; f.material.uniforms.uA.value = k * (0.7 - 0.42 * closeUp) * (0.8 + 0.2 * Math.sin(t * 0.9 + u.i)); } }
  L.air.intensity += ((live ? (painel ? 0.45 : 1.6) + Math.sin(t * 2.1) * (painel ? 0.1 : 0.25) : 0) - L.air.intensity) * 0.1;
  if (props.mesa) L.air.position.set(props.mesa.g.position.x - (painel ? 0 : 0.1), props.mesa.g.position.y + (painel ? -0.02 : 0.3), painel ? 0.72 : 0.35);
  kit.glassU.uRimCol.value.setRGB(...CL.vidro.borda).multiplyScalar(CL.vidro.k); kit.glassU.uEnv.value.setRGB(...CL.vidro.ceu);
  LUZ.tSala.value = espelhoSala.vidro; LUZ.uSala.value = CL.vidro.sala; LUZ.uAmb.value.setRGB(...CL.vidro.ceu).multiplyScalar(CL.ambiente * 0.32); { let d = 9; for (const p of people.values()) if (p.jar) d = Math.min(d, camera.position.distanceTo(p.jar.position)); LUZ.uPerto.value = clamp((2.5 - d) / 0.7); } LUZ.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, renderer.getDrawingBufferSize(espS).y);
  kit.glassU.tSala.value = espelhoSala.vidro; kit.glassU.uSala.value = CL.vidro.sala * (forte ? 1 : 0.3); if (!forte) { kit.glassU.uRimCol.value.multiplyScalar(0.35); kit.glassU.uEnv.value.multiplyScalar(0.35); } kit.solU.uSolCor.value.setRGB(...CL.sol.cor).multiplyScalar(CL.caustica * (1 - L.k)); kit.solU.uSolDir.value.set(-CL.sol.pos[0], -CL.sol.pos[2]).normalize();
  kit.glassU.uKeyCol.value.setRGB(...CL.sol.cor).multiplyScalar(Math.min(1.1, 0.35 + CL.sol.k / 180));
  if (post.finish) { const u = post.finish.uniforms, o = CL.tom; u.uFrio.value.set(...o.frio); u.uQuente.value.set(...o.quente); u.uContraste.value = o.contraste; u.uCor.value = o.cor; u.uLuz.value = o.luz; }
  acende(CL.fita); strip().color.setRGB(1.5, 0.98, 0.5).multiplyScalar(show.brk ? 0.35 : 1);
  if (post.bloom) post.bloom.strength += (CL.tom.brilho * (1 - 0.6 * closeUp) - post.bloom.strength) * 0.2;   // de perto o halo ocuparia a tela toda
  if (neon) neon.update(now, state.big ? 0 : show.brk ? 0.5 : 1, CL.neon);
  for (const v of vines) v.update(t);
  for (const l of lamps) l.update(t, show.brk ? 0.35 : 1);
  if (xmas) xmas.update(t);
  if (motes) { motes.u.uTime.value = t; motes.u.uColor.value.setRGB(...CL.sol.cor).lerp(WHITE, 0.5).multiplyScalar(CL.sol.k > 100 ? 1 : 0.45); }
  if (debug.cam === undefined || !debug.cam) emCena(now, dt);
  if (caos && caos.ligado) { if (directing() && caos.inclina) camera.rotateZ(caos.inclina); document.body.classList.toggle('apagao', caos.apagao > 0); }
  fotografaSala(kit); espelha(); post.render(now);
}
// Qualidade: 2 é tudo ligado; 1 tira a suavização e desenha o fundo com metade da frequência; 0 tira brilho e sombras.
// Se a máquina não dá conta (menos de uns 20 quadros por segundo por alguns segundos), desce um nível sozinha e lembra disso.
let quality = 2, slow = 0, lastRaf = 0, startedAt = 0;
// guardado: '0', '1' ou '2' é escolha da pessoa e não muda sozinha; 'a0' ou 'a1' foi o automático que baixou
const QCHAVE = 'brains-cena-q'; let fixa = false;
try { const q = localStorage.getItem(QCHAVE); fixa = /^[0123]$/.test(q || ''); if (/^a?[012]$/.test(q || '')) quality = Number(q.slice(-1)); else if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) quality = 1; } catch (_) { /* sem armazenamento */ }      // celular começa no nível médio
function escolheQualidade(v) {
  fixa = v !== ''; try { if (fixa) localStorage.setItem(QCHAVE, v); else localStorage.removeItem(QCHAVE); } catch (_) { /* sem armazenamento */ }
  startedAt = Math.min(startedAt, performance.now() - 2000); setQuality(fixa ? Number(v) : window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 1 : 2);
}
// Opções finas: 'auto' segue a qualidade (sombra de contato a partir da Alta; reflexo no balcão, só na Ultra); ou ligada, ou desligada.
const OPCAO = { agua: 1, contato: 2, reflexo: 3 }; let opcoes = {}; try { opcoes = JSON.parse(localStorage.getItem('brains-cena-op')) || {}; } catch (_) { /* sem armazenamento */ }
const opcao = (k) => (opcoes[k] === 'sim' ? quality > 0 : opcoes[k] === 'nao' ? false : quality >= OPCAO[k]);
function escolheOpcao(k, v) { if (!(k in OPCAO)) return; opcoes[k] = v; try { localStorage.setItem('brains-cena-op', JSON.stringify(opcoes)); } catch (_) { /* sem armazenamento */ } if (renderer) setQuality(quality); }
// A foto da sala vazia, que a água dos potes entorta: só a janela, a cidade, o letreiro e o balcão, em meia resolução e com
// versões menores para o desfoque. Fora da Ultra ela é refeita quadro sim, quadro não (na Média, um em cada três).
const agua = { rt: null, n: 0 };
function fotografaSala(kit) {
  if (!opcao('agua')) { if (agua.rt) { agua.rt.dispose(); agua.rt = null; kit.fundoU.tFundo.value = null; } return; }
  if (renderer.shadowMap.enabled && !lights.a.shadow.map) return;      // a primeira imagem é a de verdade, que cria o mapa de sombra; sem ele os materiais desta foto ficariam quebrados
  renderer.getDrawingBufferSize(espS); const w = Math.max(8, espS.x >> 1), h = Math.max(8, espS.y >> 1); let nova = false;
  if (!agua.rt) { agua.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }); nova = true; } else if (agua.rt.width !== w || agua.rt.height !== h) { agua.rt.setSize(w, h); nova = true; }
  if (!nova && ++agua.n % (4 - quality)) return;
  camera.updateMatrixWorld(); const some = [...[...people.values()].map((p) => p.jar), ...estante, painel && painel.g, barra && barra.g, posto && posto.g, pulp && pulp.g, motes && motes.points].filter((o) => o && o.visible), sombra = renderer.shadowMap.autoUpdate, alvo = renderer.getRenderTarget(), esp = ESPELHO.uEsp.value;
  for (const o of some) o.visible = false; ESPELHO.uEsp.value = 0; kit.fundoU.tFundo.value = null; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(agua.rt); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(alvo);
  renderer.shadowMap.autoUpdate = sombra; ESPELHO.uEsp.value = esp; for (const o of some) o.visible = true; kit.fundoU.tFundo.value = agua.rt.texture; kit.fundoU.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}
// O reflexo do balcão: a sala desenhada de novo, de cabeça para baixo, só com os potes e a cidade, em meia resolução.
let espRT = null, espCam = null; const espP = new THREE.Vector3(), espD = new THREE.Vector3(), espU = new THREE.Vector3(), espPlano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function espelha() {
  const liga = opcao('reflexo') && !state.big && !palco.on && moveis.length > 0; ESPELHO.uEsp.value = liga ? 1 : 0; if (!liga) { if (espRT) { espRT.dispose(); espRT = null; } ESPELHO.tEsp.value = null; return; }
  renderer.getDrawingBufferSize(espS); const w = Math.max(8, espS.x >> 1), h = Math.max(8, espS.y >> 1); if (!espRT) espRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 2 }); else if (espRT.width !== w || espRT.height !== h) espRT.setSize(w, h);
  if (!espCam) espCam = new THREE.PerspectiveCamera(); const y = moveis[moveis.length - 1].position.y; camera.updateMatrixWorld(); camera.getWorldPosition(espP); camera.getWorldDirection(espD); espU.setFromMatrixColumn(camera.matrixWorld, 1);
  espD.add(espP); espD.y = 2 * y - espD.y; espCam.position.set(espP.x, 2 * y - espP.y, espP.z); espCam.up.set(espU.x, -espU.y, espU.z); espCam.lookAt(espD); espCam.updateMatrixWorld(); espCam.projectionMatrix.copy(camera.projectionMatrix); espCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  ESPELHO.uEspM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(espCam.projectionMatrix).multiply(espCam.matrixWorldInverse);
  const some = [...moveis, painel && painel.g, barra && barra.g, posto && posto.g, motes && motes.points].filter((o) => o && o.visible), sombra = renderer.shadowMap.autoUpdate, alvo = renderer.getRenderTarget(), corta = renderer.clippingPlanes; ESPELHO.uEsp.value = 0; ESPELHO.tEsp.value = null;
  for (const o of some) o.visible = false; espPlano.constant = -y + 0.002; renderer.clippingPlanes = [espPlano]; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(espRT); renderer.clear(); renderer.render(scene, espCam); renderer.setRenderTarget(alvo); renderer.shadowMap.autoUpdate = sombra; renderer.clippingPlanes = corta; for (const o of some) o.visible = true;
  ESPELHO.tEsp.value = espRT.texture; ESPELHO.uEsp.value = 1;
}
const espS = new THREE.Vector2();
function setQuality(q, keep) {
  quality = Math.max(0, Math.min(3, q)); slow = 0; ligaPele.value = quality > 0 ? 1 : 0; for (const p of people.values()) pelos(p);
  if (lights && lights.a) for (const s of [lights.a, lights.b, lights.canhao]) s.visible = quality > 0;      // no modo leve o programa só escurece o cenário, sem refletores
  if (keep) { try { localStorage.setItem(QCHAVE, 'a' + quality); } catch (_) { /* sem armazenamento */ } }
  if (!renderer) return;
  post.setLevel(quality, opcao('contato')); renderer.shadowMap.enabled = quality > 0; if (lights) { lights.a.castShadow = quality > 0; const s = lights.a.shadow, lado = quality === 3 ? 4096 : 2048; if (s.mapSize.x !== lado) { s.mapSize.set(lado, lado); if (s.map) { s.map.dispose(); s.map = null; } } }
  afina(scene, quality); scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  layoutSig = ''; arrange(); afina(scene, quality);
  log('qualidade da imagem: ' + ['leve', 'média', 'alta', 'ultra'][quality]);
}
debug.draw = (now) => draw(now); debug.passo = (now, dt) => viver(now, dt); debug.floor = () => floor; debug.animate = (now, dt) => { for (const p of people.values()) animate(p, now, dt, floor); };      // para testes: quadro a quadro, no relógio que eu quiser
function loop(now) {
  raf = requestAnimationFrame(loop);
  const gap = now - lastRaf; lastRaf = now;
  if (!document.hidden && gap < 1000 && now - startedAt > 9000 && quality > 0 && !fixa) { slow = gap > 38 ? slow + gap : Math.max(0, slow - gap * 2); if (slow > 5000) { setQuality(quality - 1, true); if (api.onQuality) api.onQuality(quality); } }      // abaixo de uns 26 quadros por segundo durante cinco segundos: tira efeitos sozinho
  if (now - lastDraw < 30) return;                      // no máximo uns 30 quadros por segundo
  try { draw(now); } catch (err) { if (!loop.warned) { loop.warned = true; log('quadro falhou: ' + err.message); } }
}

// ---------- montar e desmontar ----------
// Navegador sem 3D (aceleração desligada, placa bloqueada): em vez de tela preta, uma versão simples que ainda entra na chamada.
let plain = null;
function showPlain(box) {
  plain = el('div', 'sem-3d'); const t = el('div', 'sem-3d-aviso'), b = el('b'), s = el('span');
  b.textContent = 'Este navegador está sem 3D'; s.textContent = 'A chamada funciona, mas sem as cabeças. No Chrome ou no Edge: Configurações, Sistema, ligue "Usar aceleração gráfica quando disponível" e reinicie o navegador.';
  t.append(b, s); plain.names = el('div', 'sem-3d-nomes'); plain.append(t, plain.names, slot); box.replaceChildren(plain); box.hidden = false; box.classList.add('plano');
}
function mount(box, uiBox) {
  if (plain || (host === box && renderer)) return;
  unmount();
  try { const probe = document.createElement('canvas').getContext('webgl2'); if (!probe) throw new Error('sem webgl2'); const x = probe.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (_) { return showPlain(box); }
  host = box; host.hidden = false;
  canvas = document.createElement('canvas');
  labels = el('div', 'cena-labels');
  host.append(canvas); (uiBox || host).append(labels);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.12, 40);
  post = createPost(renderer, scene, camera);
  // Luz. Um ambiente de estúdio fraco só para os reflexos de metal; uma luz principal morna, de frente e de cima,
  // que faz as sombras; um preenchimento esverdeado; e o contraluz que vem da janela, da cor do céu daquela hora.
  espelhoSala = criaReflexo(renderer); CL = null; climaNome = ''; andaClima(0);
  const hemi = new THREE.HemisphereLight(0xbfe9e0, 0x07110e, 0.4); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2e2, 2.1); sun.position.set(-2.6, 3.6, 5.2); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 6; scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdce8ff, 0.4); fill.position.set(3, 0.6, 4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x9fd0ff, 1.2); rim.position.set(2.4, 2.2, -4); scene.add(rim);
  const air = new THREE.PointLight(0xff2a1f, 0, 2.4, 1.8); scene.add(air);          // o vermelho do NO AR
  // Luz de estúdio, só com o programa no ar: dois refletores cruzados no grupo, um canhão que segue quem fala, e fachos no ar atrás dos potes.
  const refletor = (cor, x, ang) => { const s = new THREE.SpotLight(cor, 0, 12, ang, 0.75, 2); s.position.set(x, 2.6, 3.4); scene.add(s, s.target); return s; };
  const facho = new THREE.ConeGeometry(0.36, 3.2, 28, 1, true); facho.translate(0, -1.6, 0);
  const fachos = [[0xffc98a, -1], [0xff5fb0, -0.38], [0x6fe8ff, 0.38], [0xffc98a, 1]].map(([cor, lado], i) => {
    const m = new THREE.Mesh(facho, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCor: { value: new THREE.Color(cor) }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uCor; uniform float uA; varying vec2 vUv; varying float vF; void main() { float a = pow(vUv.y, 0.7) * smoothstep(0.0, 0.3, vUv.y) * pow(vF, 1.6) * uA; gl_FragColor = vec4(uCor * a, a); }' }));
    m.userData = { lado, i }; m.visible = false; m.frustumCulled = false; m.renderOrder = -1; scene.add(m); return m; });
  debug.cru = () => ({ THREE, renderer, scene, camera }); debug.luz = () => lights; debug.painel = () => painel; lights = { hemi, key: sun, fill, rim, air, a: refletor(0xffdfb4, -2.2, 0.3), b: refletor(0xd6e4ff, 2.2, 0.3), canhao: refletor(0xfff1dc, 0.3, 0.085), fachos, k: 0, g: new THREE.Vector3(), q: new THREE.Vector3(), raio: 1 };
  { const a = lights.a; a.castShadow = true; a.shadow.mapSize.set(2048, 2048); a.shadow.bias = -0.0004; a.shadow.normalBias = 0.018; a.shadow.radius = 5; a.shadow.camera.near = 1; a.map = cookies().janela; }
  neon = createNeon(); scene.add(neon.group);
  studio = createStudio(); veste(studio.group, reflexo); veste(neon.group, reflexo); scene.add(studio.group);
  posto = embarque(reflexo); scene.add(posto.g); postoK = 0; barra = regua(reflexo); barra.g.visible = false; scene.add(barra.g);
  caos = createCaos({ scene, studio: () => studio, props: () => props, neon: () => neon && neon.group, people: () => people, som: (k) => { if (api.onCaosSom) api.onCaosSom(k); }, treme: (ms, amp) => { shakeUntil = performance.now() + ms; shakeAmp = amp * 500 / ms; }, flash: (r, g, b, a) => flash.set(r, g, b, a), emote: (p, kind, amp, delay, dur, auto) => emote(p, kind, amp, delay, dur, auto),
    close: (p) => { if (directing() && !intro && !palco.on) { cut('close', p, null, performance.now(), 3500, { push: 0.2 }); shot.speaker = p; } }, encara: (p) => { if (directing() && !intro && !palco.on) { cut('olhos', p, null, performance.now(), 6500, { push: 0.3 }); shot.speaker = null; } } });
  motes = createMotes(); scene.add(motes.points);
  lamps = [createLamp(1), createLamp(2)]; for (const l of lamps) scene.add(l.group);
  const today = new Date(); if (debug.natal && (today.getMonth() === 11 && today.getDate() >= 18 && today.getDate() <= 26)) { xmas = createXmas(); scene.add(xmas.group); }   // pisca-pisca na semana do Natal
  loader = loader || new GLTFLoader();
  resizer = new ResizeObserver(() => arrange()); resizer.observe(host);
  lastDraw = startedAt = performance.now();
  setQuality(quality);
  raf = requestAnimationFrame(loop);
}
function unmount() {
  cancelAnimationFrame(raf); raf = 0;
  unwatch();
  if (resizer) { resizer.disconnect(); resizer = null; }
  for (const p of [...people.values()]) drop(p);
  for (const k in props) { props[k].label.remove(); delete props[k]; }
  order = []; shelves = [];
  if (agua.rt) { agua.rt.dispose(); agua.rt = null; }
  if (espelhoSala) { espelhoSala.solta(); espelhoSala = null; }
  if (post) { post.dispose(); post = null; }
  if (renderer) { renderer.dispose(); renderer = null; }
  if (labels) labels.remove();
  if (host) { host.replaceChildren(); host.hidden = true; }
  scene = camera = canvas = labels = host = null; sun = null; shared = null; plankMats.clear(); lights = neon = motes = xmas = studio = caos = posto = barra = barraDica = painel = null; painelTipo = ''; vines = []; lamps = []; layoutSig = '';
}

// ---------- câmera: só mede o rosto, nada sai daqui além dos números ----------
let landmarker = null, video = null, watchTimer = 0, mine = null, mineAt = 0, medida = null, lastVideoTime = -1, lastSent = 0;
const fmtx = new THREE.Matrix4(), fe = new THREE.Euler();
async function watch(stream) {
  unwatch();
  if (!landmarker) {
    const { FaceLandmarker, FilesetResolver } = await import('../vendor/mp/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks('vendor/mp/wasm');
    const opts = (delegate) => ({ baseOptions: { modelAssetPath: 'models/face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
    try { landmarker = await FaceLandmarker.createFromOptions(files, opts('GPU')); }
    catch (_) { landmarker = await FaceLandmarker.createFromOptions(files, opts('CPU')); }
  }
  video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play().catch(() => {});
  lastVideoTime = -1; medida = new Camera();
  watchTimer = setInterval(measure, 50);
  log('câmera movendo a cabeça');
}
function unwatch() {
  clearInterval(watchTimer); watchTimer = 0;
  if (video) { video.srcObject = null; video = null; }
  if (mine) { mine = null; if (api.onPose) api.onPose(0); }
}
function measure() {
  if (!video || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const now = performance.now();
  let r;
  try { r = landmarker.detectForVideo(video, now); } catch (_) { return; }
  const cats = r.faceBlendshapes && r.faceBlendshapes[0], m = r.facialTransformationMatrixes && r.facialTransformationMatrixes[0];
  if (!cats || !m) return;
  const s = {}; for (const c of cats.categories) s[c.categoryName] = c.score;
  fmtx.fromArray(m.data); fe.setFromRotationMatrix(fmtx, 'YXZ');
  mine = medida.ler(s, fe, now);
  mineAt = now;
  if (api.onPose && now - lastSent > 55) { lastSent = now; api.onPose(mine); }
}

const slot = el('div', 'cena-slot');
const clockSlot = el('span', 'cena-relogio');
const api = { abre, get abrindo() { return !!intro; }, canto, silaba, daSilaba, fx, redress() { for (const p of people.values()) if (/^t\d$/.test(lookOf(p.head).base)) dress(p); }, EMOTES: Object.keys(EMO),
  // Careta pedida por alguém (id vazio: eu). No programa, a câmera vai conferir.
  emote(id, kind) {
    let p = id ? people.get(id) : null; if (!id) for (const o of people.values()) if (o.me) p = o;
    if (!p || !EMO[kind]) return;
    emote(p, kind, 1); if (kind === 'riso') spread(p, 'riso'); else responde(p, kind);
    const now = performance.now();
    if (directing() && !palco.on && shot && shot.subj !== p && shot.kind !== 'abertura' && now - shot.at > 2500) { const sp = shot.speaker; cut('close', p, null, now, Math.min(3200, EMO[kind].dur + 800), { move: 'push' }); shot.speaker = sp; }
  },
  onde, LOOKS, lookOf, cleanLook, makeLook, focus: (on) => { focusOn = !!on; }, debug, get quality() { return quality; }, setQuality: (q) => setQuality(q, true), slot, clockSlot, setProps, setShow, onShot: null, onAct: null, onPosto: null, onBarra: null, escolheQualidade, escolheOpcao, escolheClima, get clima() { return climaQuer; }, get opcoes() { return opcoes; }, get qualidadeFixa() { return fixa ? String(quality) : ''; }, barra: { onde: (a) => ondeBarra(a), estado: (a, e) => { if (barra) barra.estado(a, e); }, foca: (a) => { if (barra) { barra.foca(a); if (state.inCall) dicaBarra(a); } }, get g() { return barra && barra.g; } }, posto: { onde: (act) => { let m = null; posto.g.traverse((o) => { if (o.userData.act === act) m = o; }); const r = host.getBoundingClientRect(); m.getWorldPosition(pv3).project(camera); return [r.left + (pv3.x + 1) / 2 * r.width, r.top + (1 - pv3.y) / 2 * r.height]; }, rect: () => (posto && noSaguao && renderer ? retangulo(posto.g, posto.placa, posto.meia[0], posto.meia[1]) : null), nome: (o) => { if (posto) Object.assign(posto.estado, o); }, foca: (a) => { if (posto) posto.foca(a); }, aperta: (a) => { if (posto) posto.aperta(a); }, erro: () => { if (posto) posto.estado.erro = performance.now() + 1400; } }, onCaosSom: null, get caosDebug() { return caos; }, caos: (tipo, id) => { if (caos) caos.sabota(tipo, id ? people.get(id) : null); }, quemFala: () => (floor && floor.online ? floor.id : ''), onLayout: null, onPalco: null, onPlateia: null, onQuality: null, dicas(ms) { for (const k in props) props[k].label.classList.add('guia'); setTimeout(() => { for (const k in props) props[k].label.classList.remove('guia'); }, ms); }, balao, tecla: () => { tecla = performance.now(); }, get palco() { return palco.on ? palco.mode : ''; }, get tvRect() { return tvRect; }, get termRect() { return termRect; }, get rola() { return state.rola; }, pause: () => { cancelAnimationFrame(raf); raf = 0; }, step: (now) => draw(now), get pose() { return mine; }, shot: (now) => { draw(now === undefined ? performance.now() : now); return canvas.toDataURL('image/jpeg', 0.88); }, CAST, mount, unmount, sync, merge, forget, onForget: null, shelf: shelfList, watch, unwatch, onPose: null, get mounted() { return !!renderer; }, get people() { return people; } };
T.cena = api;
window.dispatchEvent(new Event('brains-cena'));
