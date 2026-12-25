// A chamada como cena: uma prateleira de potes, uma cabeça por pessoa.
// Cada aparelho desenha a cena inteira. Pela rede só passam a voz (como antes) e, de quem está com a câmera
// ligada, uma dúzia de números por instante (giro da cabeça, olhos, sobrancelhas). Nenhum vídeo de rosto é enviado.
// A boca segue a voz de cada um, medida aqui mesmo no som que chega.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/jsm/environments/RoomEnvironment.js';
import { createBackdrop, createPost, jarKit, createNeon, createVines, createMotes, LOOKS, parseLook, makeLook, buildExtras, weatherAt, createLamp, createXmas } from './cenario.js?v=0.21.0';
import * as objetos from './objetos.js?v=0.21.0';

const T = (window.Telepatia = window.Telepatia || {});
const log = (text) => { if (T.log) T.log('cena', text); };

const CAST = { capita: 'A Capitã', forasteiro: 'O Forasteiro', cientista: 'A Cientista', viajante: 'A Viajante', diplomata: 'A Diplomata', anciao: 'O Ancião', mecanico: 'O Mecânico', piloto: 'O Piloto', t1: 'Turma 1', t2: 'Turma 2', t3: 'Turma 3' };      // t1 a t3 são cifradas: ver turma.js
const USED = ['eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight',
  'mouthSmileLeft', 'mouthSmileRight', 'cheekSquintLeft', 'cheekSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawOpen', 'mouthFunnel', 'mouthPucker',
  'mouthStretchLeft', 'mouthStretchRight', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight',
  'eyeLookDownLeft', 'eyeLookDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthClose', 'mouthPressLeft', 'mouthPressRight', 'noseSneerLeft', 'noseSneerRight', 'cheekPuff', 'mouthFrownLeft', 'mouthFrownRight',
  'eyeSquintLeft', 'eyeSquintRight', 'mouthLeft', 'mouthRight', 'jawLeft', 'jawRight', 'jawForward', 'mouthShrugUpper', 'mouthShrugLower', 'mouthDimpleLeft', 'mouthDimpleRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'tongueOut'];
const U = Object.fromEntries(USED.map((n, i) => [n, i]));

// Tempos do combinado.
const TIRED_MS = 5 * 60e3, SLEEP_MS = 15 * 60e3;          // sem falar: cansa, depois dorme
const DUST_FROM = 3, DUST_FULL = 14, YELLOW_FROM = 30, YELLOW_FULL = 60;   // dias fora
const DAY = 86400e3;
const SHELF_KEY = 'brains-prateleira';

const DX = 0.46, DY = 0.66, NECK = -0.275;
// A água é a mesma para todo mundo: clara, de rio. Só muda com o abandono (amarela).
const WATER = new THREE.Color(0x2f9aa0), STALE = new THREE.Color(0xc9b534), GLOW = new THREE.Color(0x4fdcdc), STALE_GLOW = new THREE.Color(0xd6c22a);

let renderer, scene, camera, canvas, host, labels, loader, raf = 0, lastDraw = 0, resizer = null;
let audioCtx = null, shelves = [], shared = null;
let backdrop = null, post = null, lights = null, neon = null, vines = [], motes = null, lamps = [], xmas = null, layoutSig = '';
const upU = { value: new THREE.Vector3(0, 1, 0) }, mouse = { x: 0, y: 0, tx: 0, ty: 0 };
const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    poolG: new THREE.PlaneGeometry(0.86, 0.86),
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
    post: std({ color: 0x1b2422, metalness: 0.8, roughness: 0.45 }),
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
  p.poolMat = new THREE.MeshBasicMaterial({ map: s.kit.pool, color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  add(s.poolG, p.poolMat, -0.3805, 1).rotation.x = -Math.PI / 2;
  // o líquido, com luz própria
  p.liquid = s.kit.liquid(p.seed, false); add(s.water, p.liquid, -0.1, 5);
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
  root.userData.anchors = A;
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
      loader.load('avatars/' + id + '.glb?v=0.21.0', (gltf) => resolve(measureHead(gltf.scene)), undefined, () => { models.delete(id); reject(new Error('não carregou ' + id)); });
    }));
  }
  return models.get(id);
}
async function dress(p) {
  const want = lookOf(p.head).base, token = (p.token = (p.token || 0) + 1);
  let src;
  try { src = (/^t\d$/.test(want) && await loadTurma(want)) || await loadModel(/^t\d$/.test(want) ? 'capita' : want); } catch (err) { log(err.message); return; }
  if (p.token !== token || !people.has(p.id)) return;
  undress(p);
  const model = src.clone(true), at = src.userData.head;
  model.position.set(-at.x, 0.24 - at.top, -at.z);     // topo da cabeça na altura 0 do pote, centrada
  p.meshes = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    let m = (o.material = o.material.clone()); const n = m.name || o.name || '';
    if (/suit|shirt|dress|cloth|jacket|coat|sweater|blouse/i.test(n)) { o.visible = false; return; }
    if (o.morphTargetDictionary) { o.userData.map = USED.map((k) => o.morphTargetDictionary[k] ?? -1); o.morphTargetInfluences.fill(0); p.meshes.push(o); }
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
    if (!mouth) parts().kit.underlight(m, p.jarU, p.shadeU, upU, tint);  // e a luz do pote bate na cabeça
    m.needsUpdate = true;
  });
  // Cabelo em duas passadas: o miolo, sólido, e por cima as pontas e a franja, translúcidas. Sem isso a borda fica serrilhada.
  const soft = [];
  model.traverse((o) => { if (o.isMesh && o.userData.hair) soft.push(o); });
  for (const o of soft) {
    const s = new THREE.Mesh(o.geometry, o.material.clone()); s.material.transparent = true; s.material.depthWrite = false; s.material.alphaTest = 0.03; s.renderOrder = 3; s.frustumCulled = false;
    s.morphTargetInfluences = o.morphTargetInfluences; s.morphTargetDictionary = o.morphTargetDictionary;
    parts().kit.underlight(s.material, p.jarU, p.shadeU, upU, p.hairU);
    s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); o.parent.add(s);
  }
  p.teethY = src.userData.teethY; p.anchors = src.userData.anchors;
  p.pintada = !p.meshes.some((o) => /brow/i.test(o.name));      // sobrancelha na própria pele: puxar demais borra
  p.model = model; p.dressed = want; p.pivot.add(model);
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
}
function undress(p) {
  if (!p.model) return;
  p.pivot.remove(p.model);
  p.model.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });   // malhas e texturas são do arquivo, que fica guardado
  p.model = null; p.meshes = []; p.extras = null;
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
    p.bins = new Uint8Array(p.analyser.frequencyBinCount);
  } catch (err) { log('sem medidor de voz: ' + err.message); }
}
// Abertura da boca e formato (mais "ó" com graves, mais "ê" com agudos), a partir do som.
// O volume é medido na onda em si. O ruído de fundo de cada pessoa é aprendido e descontado, para a boca
// fechar de verdade entre uma fala e outra.
function hear(p) {
  p.jaw = p.round = p.wide = 0;
  if (!p.analyser) return;
  if (!p.wave) { p.wave = new Float32Array(p.analyser.fftSize); p.bins = new Uint8Array(p.analyser.frequencyBinCount); p.noise = 0.004; }
  p.analyser.getFloatTimeDomainData(p.wave);
  const N = p.wave.length; let sum = 0; for (let i = N - 512; i < N; i++) sum += p.wave[i] * p.wave[i];      // o volume vem do trecho mais recente
  const rms = Math.sqrt(sum / 512);
  p.noise = rms < p.noise ? rms * 0.3 + p.noise * 0.7 : Math.min(0.03, p.noise * 1.0015 + 1e-6);      // desce rápido, sobe bem devagar
  const gate = Math.max(0.01, p.noise * 3), db = 20 * Math.log10(Math.max(rms, 1e-5) / gate);
  if (db <= 0) return;
  const loud = clamp(db / 20);                           // 20 dB acima do piso: boca toda aberta
  p.analyser.getByteFrequencyData(p.bins);
  const hz = audioCtx.sampleRate / N, band = (a, b) => { let t = 0, i0 = Math.round(a / hz), i1 = Math.round(b / hz); for (let i = i0; i < i1; i++) t += Math.pow(10, (p.bins[i] / 255 * 70 - 100) / 20); return t / (i1 - i0); };
  const low = band(180, 700), mid = band(700, 2500), high = band(2500, 6000), all = low + mid + high + 1e-9;
  p.jaw = loud; p.round = clamp((low / all - 0.55) * 3) * loud; p.wide = clamp((high / all - 0.12) * 4) * loud;
  // A melodia da fala: a altura da voz comparada com a altura habitual da própria pessoa. Voz subindo, sobrancelha subindo.
  if (loud > 0.25 && (p.tick = (p.tick || 0) + 1) % 3 === 0) {
    const f = pitchOf(p);
    if (f) { const lf = Math.log2(f); p.f0m = p.f0m === undefined ? lf : p.f0m + (lf - p.f0m) * 0.02; p.tone = (p.tone || 0) + (clamp((lf - p.f0m) * 2.2, -1, 1) - (p.tone || 0)) * 0.5; p.voiced = performance.now(); }
  }
}
// Altura da voz por autocorrelação, com o som reduzido a um quarto das amostras. Devolve 0 quando não há nota clara (chiado, sopro).
const corr = new Float32Array(400);
function pitchOf(p) {
  const w = p.wave, n = w.length >> 2, d = p.dec || (p.dec = new Float32Array(n));
  for (let i = 0; i < n; i++) d[i] = (w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3]) * 0.25;
  const sr = audioCtx.sampleRate / 4, lo = Math.floor(sr / 480), hi = Math.min(n >> 1, corr.length - 1, Math.ceil(sr / 75)), m = n - hi;
  let e0 = 0; for (let i = 0; i < m; i++) e0 += d[i] * d[i];
  let best = 0;
  for (let L = lo; L <= hi; L++) { let s = 0, e1 = 0; for (let i = 0; i < m; i++) { s += d[i] * d[i + L]; e1 += d[i + L] * d[i + L]; } const r = s / Math.sqrt(e0 * e1 + 1e-12); corr[L] = r; if (r > best) best = r; }
  if (best < 0.55) return 0;
  for (let L = lo; L <= hi; L++) if (corr[L] > best * 0.9 && corr[L] >= corr[L + 1]) return sr / L;       // o primeiro pico forte, para não cair uma oitava
  return 0;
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
      if (x.online) p.wake = now;
    }
    if (x.fake) p.fake = x.fake; if (x.quiet) p.spoke = now - x.quiet;
    if (x.online && p.online === false) { p.wake = now; p.spoke = now; }      // estava dormindo na prateleira e entrou
    Object.assign(p, { name: x.name || '?', head: x.head, online: x.online, me: !!x.me, peer: x.peer || null, track: x.track || null, since: x.since || 0 });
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
  scene.remove(p.jar); for (const m of [p.liquid, p.liquidTop, p.dustMat, p.ringMat, p.padMat, p.poolMat, p.plateMat, p.plateTex, p.meniscoMat, p.fizzMat]) m.dispose(); p.label.remove(); if (p.balao) p.balao.el.remove();
  people.delete(p.id);
}

// ---------- objetos da cena ----------
// Tudo 3D, na mesma luz dos potes, em cima de uma bancada embaixo das prateleiras:
// o terminal (chat), a TV (transmissão), o despertador (hora e tempo de chamada) e o rádio (música).
const props = {}, state = { palco: false, modo: 'auto', digita: false, rascunho: '', rola: 0, msgs: [], canal: 'geral', inCall: false, tela: false, big: false, music: false, unread: 0 }; debug.props = props; debug.camera = () => camera;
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
function setProps(patch) { const was = state.big + '|' + state.tela; Object.assign(state, patch); paintTerm(true); paintTv(); if (was !== state.big + '|' + state.tela) arrange(); }
let blink = 0;
function animateProps(now, dt) {
  if (!props.clock) return;
  const d = new Date(), sec = d.getSeconds(), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
  [hr * 30, min * 6, sec * 6].forEach((deg, n) => { props.clock.hands[n].rotation.z = -THREE.MathUtils.degToRad(deg); });
  const b = Math.floor(now / 500) % 2; if (b !== blink) { blink = b; paintTerm(!!b); }
  const r = props.radio, on = state.music && state.inCall, t = now / 1000;
  r.dial.material.emissiveIntensity += ((on ? 0.95 : state.inCall ? 0.16 : 0.03) - r.dial.material.emissiveIntensity) * 0.1;
  r.glow = (r.glow || 0) + ((on ? 1 : 0) - (r.glow || 0)) * Math.min(1, dt * 3); r.wave(t, r.glow);
  r.needle.position.x = 0.085 + (on ? Math.sin(t * 0.35) * 0.045 : -0.03);
  r.g.position.y = r.baseY + (on ? Math.abs(Math.sin(t * 6.2)) * 0.008 : 0);          // pula no ritmo
  r.ant.rotation.z = -0.5 + (on ? Math.sin(t * 12.4) * 0.05 : 0);
  if (on) r.knobs[0].rotation.z = Math.sin(t * 0.7) * 1.2;
  props.chat.led.material.color.setHex(state.inCall ? 0x4dff9a : 0x143322);
  // medidores: a voz mais alta da sala; os dois ponteiros não andam colados
  let loud = 0; for (const p of people.values()) if (p.online) loud = Math.max(loud, p.jaw || 0);
  props.mesa.vu.forEach((v, i) => { const want = state.inCall ? clamp(loud * (i ? 0.92 : 1) + (on ? 0.25 + Math.abs(Math.sin(t * 5.4 + i)) * 0.25 : 0)) : 0; v.a += (want - v.a) * Math.min(1, dt * (want > v.a ? 14 : 5)); v.n.rotation.z = 0.8 - v.a * 1.55; v.face.material.color.setScalar(state.inCall ? 0.95 : 0.22); });
  props.tv.glass.visible = !state.tela;
  props.tv.led.material.color.setHex(state.tela ? 0xff4a3a : 0x551111);
  for (const k in props) { const p = props[k], want = (hover && hover.p === p && !hover.part ? 1.07 : 1) * (p.size || 1); p.g.userData.grow += (want - p.g.userData.grow) * Math.min(1, dt * 14); p.g.scale.setScalar(p.g.userData.grow); }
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
  const hit = ray.intersectObjects(Object.values(props).map((p) => p.g), true)[0];
  if (!hit) return null;
  let o = hit.object, part = null; while (o && !o.userData.name) { if (!part && o.userData.act) part = o; o = o.parent; }
  if (!o) return null;
  const p = props[o.userData.name], act = part ? part.userData.act : o.userData.act;
  return act ? { p, act, part, tip: part ? part.userData.tip : p.tip } : null;
}
addEventListener('mousemove', (e) => {
  mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1;
  const h = state.inCall ? pick(e) : null;
  if ((h && h.p) !== (hover && hover.p) || (h && h.part) !== (hover && hover.part)) { if (hover) hover.p.label.classList.remove('mostra'); hover = h; if (h) { h.p.label.firstChild.textContent = h.tip; h.p.label.classList.add('mostra'); } }
  document.documentElement.style.cursor = hover ? 'pointer' : '';
});
addEventListener('click', (e) => { const h = state.inCall ? pick(e) : null; if (!h) return; if (h.part) h.part.userData.press = performance.now(); if (api.onAct) api.onAct(h.act); });

const plankMats = new Map();
function plankMat(wide) { const k = Math.round(wide * 4); if (!plankMats.has(k)) { const m = parts().wood.clone(); m.map = m.map.clone(); m.map.repeat.set(wide * 0.9, 1); m.map.needsUpdate = true; plankMats.set(k, m); } return plankMats.get(k); }
let sun = null;
// ---------- arrumação ----------
// De cima para baixo: o letreiro e a viga de cima (ou a TV em close, quando há transmissão), as prateleiras
// de potes e a bancada dos objetos. O móvel só é refeito quando a arrumação muda de verdade.
const DESK = 0.5, TV_BIG = 2.8, TV_W = objetos.TV.w, TV_H = objetos.TV.h;
const strip = () => parts().strip || (parts().strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.98, 0.5), toneMapped: false }));
const brass = () => parts().brass || (parts().brass = new THREE.MeshStandardMaterial({ color: 0xb8924e, metalness: 1, roughness: 0.32 }));
function arrange() {
  if (!renderer || !host) return;
  if (!props.chat) buildProps();
  const w = host.clientWidth || 1, h = host.clientHeight || 1, n = Math.max(1, order.length);
  const ratio = Math.min(window.devicePixelRatio || 1, quality === 2 ? 1.5 : quality === 1 ? 1.25 : 1);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  if (post) post.setSize(w, h, ratio);
  const aspect = w / h, fov = 24, tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const tvBig = aspect < 0.8 ? 1.35 : TV_BIG;
  const tvBlock = state.big ? tvBig + 0.06 : 0, tvWide = state.big ? TV_W * (tvBig / TV_H) + 0.1 : 0, room = Math.min(0.12, 30 / h);
  // Com a TV em close não sobra altura para a bancada nem para o letreiro: os objetos sobem para as pontas da última prateleira.
  const tall2 = aspect < 0.8 && !state.big;             // tela em pé: os objetos se dividem em duas bancadas e o móvel pode ser mais estreito
  const deskH = state.big ? 0 : tall2 ? DESK * 2 : DESK, rowWide = (c) => (state.big ? c * DX + (aspect < 0.8 ? 1.5 : 2.2) : Math.max(c * DX + (tall2 ? 0.62 : 0.78), tall2 ? 1.56 : 2.45));
  const headH = (wd) => (state.big ? 0 : 0.2 + 0.37 * Math.min(1, wd / 2.6));
  // Entre uma prateleira e a de baixo precisa caber a plaquinha com os botões: o vão é medido em pixels,
  // então depende do tamanho final dos potes. Três passadas bastam.
  let cols = 1, best = 1e9, gap = 0.14, rowH = DY, total = 1;
  for (let pass = 0; pass < 3; pass++) {
    rowH = DY + gap; cols = 1; best = 1e9;
    for (let c = 1; c <= Math.min(n, 8); c++) {         // a grade que deixa os potes maiores
      const r = Math.ceil(n / c), wide = Math.max(rowWide(c), tvWide), tall = tvBlock + headH(rowWide(c)) + r * rowH + deskH + 0.07;
      const need = Math.max(tall / 2 / (1 - room), (wide + 0.5) / 2 / aspect);      // folga: o que está na frente da bancada aparece maior
      if (need < best - 1e-6) { best = need; cols = c; total = tall; }
    }
    gap = 78 * (2 * best * 1.04 / h);
  }
  const rows = Math.ceil(n / cols), wideRow = rowWide(cols), head = headH(wideRow);
  camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix();
  const dist = best / tan * 1.04, drop = room * dist * tan;
  wide.pos.set(0, 0.03 - drop, dist); wide.look.set(0, -drop, 0);
  const sig = [w, h, cols, rows, state.big, tall2, wideRow.toFixed(3), total.toFixed(3), order.join(',')].join('|'), changed = sig !== layoutSig;
  if (changed) shot = null;
  if (changed || !directing()) { camera.position.copy(wide.pos); camera.lookAt(wide.look); camera.updateMatrixWorld(); }
  let top = total / 2 - 0.07;
  top -= head;
  order.forEach((id, i) => {
    const p = people.get(id); if (!p) return;
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, c = i - r * cols;
    p.x = (c - (inRow - 1) / 2) * DX; p.y = top - r * rowH - 0.2;
    p.jar.position.set(p.x, p.y, 0);
  });
  const deskY = state.big ? top - (rows - 1) * rowH - 0.5825 : top - rows * rowH - (DESK - 0.14), deskY2 = deskY - DESK;
  const edge = wideRow / 2, beamY = top + 0.085;
  if (changed) {
    layoutSig = sig; for (const p of people.values()) p.side = undefined;
    for (const s of shelves) { scene.remove(s); if (s.geometry) s.geometry.dispose(); }
    shelves = [];
    const put = (geo, mat, x, y, z, shadow) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow) m.castShadow = m.receiveShadow = true; scene.add(m); shelves.push(m); return m; };
    const lit = (y, wd) => { put(new THREE.BoxGeometry(wd - 0.16, 0.007, 0.016), strip(), 0, y, 0.215); put(new RoundedBoxGeometry(wd - 0.12, 0.012, 0.03, 1, 0.003), parts().post, 0, y + 0.006, 0.215); };
    // prateleiras de madeira com filete de latão na frente e uma fita de luz por baixo, iluminando a fileira seguinte
    for (let r = 0; r < rows; r++) {
      const y = top - r * rowH - 0.6025;
      put(new RoundedBoxGeometry(wideRow, 0.04, 0.54, 2, 0.008), plankMat(wideRow), 0, y, 0, true);
      put(new RoundedBoxGeometry(wideRow, 0.01, 0.008, 1, 0.003), brass(), 0, y + 0.012, 0.272);
      if (r < rows - 1 || !state.big) lit(y - 0.026, wideRow);
    }
    // bancada dos objetos
    if (!state.big) for (const y of tall2 ? [deskY, deskY2] : [deskY]) { put(new RoundedBoxGeometry(wideRow + 0.1, 0.06, 0.74, 2, 0.01), plankMat(wideRow), 0, y - 0.03, 0.06, true); put(new RoundedBoxGeometry(wideRow + 0.1, 0.012, 0.008, 1, 0.003), brass(), 0, y - 0.012, 0.432); if (y !== deskY) lit(deskY - 0.066, wideRow); }
    // estrutura de aço preto: quatro montantes, travessas na altura de cada prateleira e a viga de cima com sua fita de luz
    const bottom = (state.big ? top - (rows - 1) * rowH - 0.6 : tall2 ? deskY2 : deskY) - 0.12, topY = state.big ? top + 0.06 : beamY + 0.02, high = topY - bottom;
    for (const sx of [-1, 1]) {
      for (const z of [-0.265, 0.265]) put(new RoundedBoxGeometry(0.028, high, 0.028, 1, 0.005), parts().post, sx * (edge + 0.014), bottom + high / 2, z, true);
      for (let r = 0; r <= rows; r++) put(new THREE.BoxGeometry(0.02, 0.02, 0.53), parts().post, sx * (edge + 0.014), r === 0 ? topY - 0.014 : top - (r - 1) * rowH - 0.6025, 0);
    }
    if (!state.big) { for (const z of [-0.265, 0.265]) put(new RoundedBoxGeometry(wideRow + 0.056, 0.028, 0.028, 1, 0.005), parts().post, 0, beamY, z, true); lit(beamY - 0.018, wideRow); }
    if (sun) { const c = sun.shadow.camera, half = Math.max(wideRow, tvWide) / 2 + 0.6; c.left = -half; c.right = half; c.top = total / 2 + 0.7; c.bottom = -total / 2 - 0.7; c.near = 0.1; c.far = 16; c.updateProjectionMatrix(); }
  }
  // letreiro, plantas e poeira no ar acompanham o tamanho do móvel
  if (neon) { const s = Math.min(1, wideRow / 2.6); neon.group.visible = !state.big; neon.group.scale.setScalar(s); neon.group.position.set(0, beamY + 0.05 + 0.2 * s, 0.03); }
  vines.forEach((v, i) => { v.group.visible = !state.big; v.group.position.set((i ? 1 : -1) * (edge - 0.17), beamY + 0.014, 0.02); });
  if (motes) motes.u.uBox.value.set(edge + 0.7, total / 2 + 0.1, 1.3);
  // lâmpadas pendentes nas laterais, quando sobra espaço ao lado do móvel
  const visHalf = (dist - 0.4) * tan * aspect, slack = visHalf - (edge + 0.12);
  lamps.forEach((l, i) => { l.group.visible = !state.big && slack > 0.16; l.group.position.set((i ? 1 : -1) * (edge + 0.12 + slack * (i ? 0.45 : 0.6)), top - 0.12 - i * 0.34, 0.4); });
  if (xmas) { xmas.group.visible = !state.big; xmas.group.position.set(0, beamY - 0.04, 0.285); xmas.group.scale.set(wideRow / 2, 1, 1); }
  const place = (k, x, y, size) => { const p = props[k]; p.g.userData.bx = x; p.g.userData.bz = state.big && k !== 'tv' ? 0 : 0.05; p.size = size; p.baseY = y; p.g.userData.grow = size; p.g.position.set(x, y, state.big && k !== 'tv' ? 0 : 0.05); };
  if (tall2) { place('chat', -edge + 0.25, deskY, 1); place('tv', edge - 0.25, deskY, 1); place('mesa', -edge + 0.27, deskY2, 1); place('clock', 0.13, deskY2, 1); place('radio', edge - 0.2, deskY2, 1); }
  else {
    place('chat', -edge + 0.27, deskY, 1); place('radio', edge - 0.4, deskY, 1); place('clock', edge - 0.7, deskY, 1);      // longe da trepadeira
    place('mesa', state.big ? -edge + 0.78 : 0.055, deskY, 1);
    if (state.big) place('tv', 0, -total / 2 + 0.05, tvBig / TV_H); else place('tv', -edge + 0.78, deskY, 1);
  }
  props.tv.g.scale.setScalar(props.tv.size); props.tv.stand.visible = !state.big; props.tv.hang.visible = state.big;
  if (state.big) { const sz = props.tv.size, len = Math.max(0.01, top - (rows - 1) * rowH - 0.62 - (props.tv.g.position.y + 0.3 * sz)) / sz; for (const r of props.tv.hang.children) if (r.userData.haste) { r.scale.y = len; r.position.y = 0.3 + len / 2; } }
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
    if (p.me && slot.parentNode === p.label) {              // com a TV em close, os meus botões vão para a esquerda, fora da imagem
      const lado = state.big && w > h * 1.2; if (lado) { slot.style.position = 'absolute'; slot.style.left = (16 - parseFloat(p.label.style.left) + p.label.offsetWidth / 2).toFixed(1) + 'px'; slot.style.top = (h / 2 - 135 - ly).toFixed(1) + 'px'; } else if (slot.style.position) slot.style.cssText = ''; slot.classList.toggle('coluna', lado);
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
  tvRect = retangulo(props.tv.g, props.tv.screen, objetos.TV.sw / 2, objetos.TV.sh / 2); if (state.digita || frente > 0) termRect = retangulo(props.chat.g, props.chat.tela, 0.199, 0.092);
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
  if (p.balao) p.balao.el.remove(); const e = el('div', 'cena-balao'), s = el('span'); s.textContent = texto.length > 140 ? texto.slice(0, 138) + '…' : texto; e.append(s); labels.append(e); p.balao = { el: e, ate: performance.now() + 4500 + Math.min(6000, texto.length * 55) }; project(); return true;
}

// ---------- programa: o diretor de cortes ----------
// Com o programa no ar, a câmera deixa de ser fixa: close em quem fala, reação de quem ouve, plano aberto,
// outro ângulo. Corte seco entre um plano e outro; dentro do plano, a câmera só se aproxima devagar.
const wide = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
let shot = null, lastFloor = null, floorSince = 0, lastSpeaker = null;
const directing = () => show.on && !show.brk && !state.big && !!camera;
function setShow(patch) {
  const was = directing(), wasOn = show.on; Object.assign(show, patch); paintSign();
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
// A TV sai da bancada e vira o telão: fica presa à câmera, sempre de frente, e divide o quadro com as cabeças.
//   conteudo: a tela toma o quadro · comenta: tela grande e quem fala ao lado · canto: a pessoa em cheio, a tela pequena
//   mesa: tela em cima e todo mundo embaixo, para quando a conversa esquenta
const palco = { on: false, mode: 'conteudo', since: 0, cx: 0.5, cy: 0.5, h: 0.2, ox: 0, oy: 0, k: 0.1 };
function quadro(mode) {               // centro e altura da imagem (a moldura sobra em volta) e a área livre das pessoas, em frações do quadro
  const a = camera.aspect, W2H = 16 / 9, H = (larg, alt) => Math.min(alt, larg * a / W2H), base = 0.2, topo = 0.075, lado = 0.0425;
  if (a < 1) {
    const h = H(0.9, 0.56), hc = H(0.5, 0.3), t = 0.07;
    if (mode === 'conteudo') return { cx: 0.5, cy: 0.42, h, r: { cx: 0.5, cy: 0.82, w: 1, h: 0.34 } };
    if (mode === 'canto') return { cx: 0.29, cy: t + hc * (topo + 0.5), h: hc, r: { cx: 0.5, cy: 0.6, w: 1, h: 0.78 } };
    const fim = t + h * (1 + topo + base); return { cx: 0.5, cy: t + h * (topo + 0.5), h, r: { cx: 0.5, cy: (1 + fim) / 2, w: 1, h: 1 - fim } };
  }
  if (mode === 'conteudo') return { cx: 0.5, cy: 0.49, h: H(0.95, 0.94), r: { cx: 0.5, cy: 0.5, w: 1, h: 1 } };
  if (mode === 'canto') { const h = H(0.3, 0.36), w = h * W2H / a; return { cx: 0.015 + w * (lado + 0.5), cy: 0.03 + h * (topo + 0.5), h, r: { cx: 0.62, cy: 0.5, w: 0.6, h: 1 } }; }
  if (mode === 'mesa') { const h = H(0.6, 0.5), fim = 0.015 + h * (1 + topo + base); return { cx: 0.5, cy: 0.015 + h * (topo + 0.5), h, r: { cx: 0.5, cy: (1 + fim) / 2, w: 1, h: 1 - fim } }; }
  const h = H(0.625, 0.74), w = h * W2H / a, fim = 0.012 + w * (1 + 2 * lado); return { cx: 0.012 + w * (lado + 0.5), cy: 0.47, h, r: { cx: (1 + fim) / 2, cy: 0.5, w: 1 - fim, h: 1 } };
}
const area = () => (palco.on ? quadro(palco.mode).r : { cx: 0.5, cy: 0.5, w: 1, h: 1 });
function vai(mode, now) { if (palco.mode === mode && palco.on) return; palco.mode = mode; palco.since = now; if (api.onPalco) api.onPalco(mode); }
function sairPalco() { if (!palco.on) return; palco.on = false; if (camera) camera.clearViewOffset(); if (props.tv) props.tv.g.quaternion.identity(); shot = null; if (api.onPalco) api.onPalco(''); arrange(); }
const comTela = () => state.palco && show.on && !show.brk;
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
  const on = [...people.values()].filter((p) => p.online), off = [...people.values()].filter((p) => !p.online && !p.lobby);
  const talking = on.filter((p) => (p.jaw || 0) > 0.25).length;
  overlap = talking >= 2 ? overlap || now : 0;                                  // duas pessoas ao mesmo tempo, e desde quando
  const any = (list, not) => { const l = list.filter((p) => p !== not); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
  if (!shot) { cut(opening ? 'abertura' : 'aberto', null, null, now); opening = false; shot.speaker = null; }
  const age = now - shot.at, busy = shot.kind === 'abertura' && age < shot.dur;
  // quem fala: quase sempre fechado ou médio; de vez em quando de baixo para cima ou de perfil
  const tight = () => { const r = Math.random(); return r < 0.42 ? 'close' : r < 0.8 ? 'medio' : r < 0.91 ? 'heroi' : 'perfil'; };
  const speakerShot = (who) => { cut(tight(), who, null, now, between(PACE.hold)); shot.speaker = who; shot.since = now; lastSpeaker = who; };
  if (comTela() && !busy) {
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
    naFrente(props.tv.g, palco.cx, palco.cy, palco.h, objetos.TV.sh, props.tv.screen.position.y, 0.1062, 0.42, 1); props.tv.stand.visible = false;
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
function puff(p, size) {
  const b = p.bubbles.find((x) => x.userData.life <= 0); if (!b) return;
  b.userData.life = 1; b.position.set((Math.random() - 0.5) * 0.07, -0.19, 0.1 + Math.random() * 0.03); b.scale.setScalar(size); b.visible = true;
}
// ---------- emoções ----------
// Cada emoção é um rosto inteiro (várias formas ao mesmo tempo) mais um jeito de mexer a cabeça. Entra rápido,
// segura e sai devagar. Vem de três lugares: do botão de caretas, da voz (riso, fim de frase) e do que acontece
// em volta (alguém riu, tocou um efeito da mesa de som).
const H = { yaw: 0, pitch: 0, roll: 0, bob: 0 };
const B = (o) => { const r = {}; for (const k in o) { if (U[k] !== undefined) r[k] = o[k]; else { r[k + 'Left'] = r[k + 'Right'] = o[k]; } } return r; };
const EMO = {
  riso: { dur: 2400, w: B({ mouthSmile: 1, cheekSquint: 0.9, eyeSquint: 0.8, eyeBlink: 0.4, browInnerUp: 0.6, mouthUpperUp: 0.45, mouthDimple: 0.4 }),
    move(a, e, t, tg, p) { const h = Math.sin(t * 31); tg[U.jawOpen] = Math.max(tg[U.jawOpen], a * (0.34 + 0.2 * h)); H.pitch = -0.11 * a + h * 0.02 * a; H.bob = h * 0.004 * a; H.roll = Math.sin(t * 2.3) * 0.05 * a; if (Math.random() < 0.06 * a) puff(p, 0.8 + Math.random()); } },
  sorriso: { dur: 2200, w: B({ browInnerUp: 0.35, mouthSmile: 0.8, cheekSquint: 0.55, eyeSquint: 0.35, mouthDimple: 0.4, browOuterUp: 0.15 }), move(a) { H.roll = 0.04 * a; H.pitch = -0.02 * a; } },
  sorrisinho: { dur: 1500, w: B({ mouthSmile: 0.4, cheekSquint: 0.25, mouthDimple: 0.3 }) },
  aperto: { dur: 1200, w: B({ mouthPress: 0.8, mouthDimple: 0.5, browInnerUp: 0.2 }) },
  surpresa: { dur: 2000, in: 90, w: B({ eyeWide: 1, browInnerUp: 1, browOuterUp: 0.55, jawOpen: 0.42, mouthFunnel: 0.3 }), move(a, e) { H.pitch = -0.09 * a; H.bob = 0.006 * a * (1 - e); } },
  susto: { dur: 1100, in: 50, w: B({ eyeWide: 1, browInnerUp: 1, browOuterUp: 0.5, jawOpen: 0.3, mouthStretch: 0.7 }), move(a, e, t) { H.pitch = -0.14 * a; H.bob = 0.012 * a * (1 - e); H.yaw = Math.sin(t * 60) * 0.012 * a; } },
  raiva: { dur: 2600, w: B({ browDown: 1, browOuterUp: 0.45, noseSneer: 0.6, eyeSquint: 0.55, mouthPress: 0.6, mouthFrown: 0.5, jawForward: 0.5, mouthUpperUp: 0.2 }), move(a, e, t) { H.pitch = 0.08 * a; H.yaw = Math.sin(t * 43) * 0.009 * a; } },
  triste: { dur: 3000, w: B({ browInnerUp: 1, mouthFrown: 1, eyeBlink: 0.28, mouthShrugLower: 0.5, eyeLookDown: 0.5, mouthPress: 0.2 }), move(a, e, t) { H.pitch = 0.15 * a; H.roll = 0.06 * a; H.bob = -0.004 * a; } },
  nojo: { dur: 2200, w: B({ noseSneer: 1, mouthUpperUp: 0.75, browDown: 0.7, eyeSquint: 0.65, mouthFrown: 0.5, mouthShrugLower: 0.3 }), move(a) { H.yaw = -0.16 * a; H.pitch = -0.04 * a; H.roll = 0.05 * a; } },
  duvida: { dur: 2400, w: { browOuterUpLeft: 1, browInnerUp: 0.3, browDownRight: 0.9, eyeSquintRight: 0.6, mouthLeft: 0.6, mouthPressLeft: 0.5, mouthDimpleLeft: 0.4 }, move(a) { H.roll = 0.13 * a; H.yaw = 0.07 * a; H.pitch = -0.02 * a; } },
  tedio: { dur: 3000, w: B({ eyeBlink: 0.42, mouthShrugUpper: 0.5, mouthPress: 0.35, browInnerUp: 0.25, mouthFrown: 0.25 }),
    move(a, e, t, tg) { const up = Math.sin(clamp(e * 1.6) * Math.PI); tg[U.eyeLookUpLeft] = tg[U.eyeLookUpRight] = up * a; tg[U.eyeLookOutLeft] = tg[U.eyeLookInRight] = up * 0.5 * a; if (e > 0.55) tg[U.cheekPuff] = Math.sin((e - 0.55) / 0.45 * Math.PI) * a; H.roll = 0.09 * a; H.pitch = -0.04 * a; } },
  lingua: { dur: 2200, w: B({ tongueOut: 1, jawOpen: 0.42, eyeSquint: 0.5, mouthSmile: 0.5, cheekSquint: 0.4, browOuterUp: 0.4 }), move(a, e, t) { H.roll = Math.sin(t * 9) * 0.07 * a; } },
  piscadela: { dur: 1300, in: 110, w: { eyeBlinkLeft: 1, eyeSquintLeft: 1, cheekSquintLeft: 0.9, mouthSmileLeft: 0.8, mouthSmileRight: 0.3, browOuterUpRight: 0.5, mouthDimpleLeft: 0.4 }, move(a) { H.roll = 0.08 * a; H.yaw = 0.05 * a; } },
  beijo: { dur: 1700, w: B({ mouthPucker: 1, mouthFunnel: 0.35, eyeBlink: 0.55, browInnerUp: 0.4 }), move(a, e) { H.pitch = 0.03 * a; H.bob = Math.sin(e * Math.PI) * 0.004 * a; } },
  ai: { dur: 1700, in: 70, w: B({ eyeBlink: 1, eyeSquint: 1, browDown: 0.9, mouthStretch: 1, noseSneer: 0.5, cheekSquint: 0.7, mouthLowerDown: 0.5, jawOpen: 0.15 }), move(a, e, t) { H.pitch = 0.06 * a; H.roll = -0.08 * a; } },
  aceno: { dur: 950, w: B({ browInnerUp: 0.12 }), move(a, e) { H.pitch = Math.sin(e * Math.PI * 2) * 0.09 * a; } },
  sim: { dur: 1500, w: B({ mouthSmile: 0.3, browOuterUp: 0.3, browInnerUp: 0.3 }), move(a, e) { H.pitch = Math.sin(e * Math.PI * 5) * 0.13 * a; } },
  nao: { dur: 1600, w: B({ mouthPress: 0.5, browDown: 0.35, mouthFrown: 0.3 }), move(a, e) { H.yaw = Math.sin(e * Math.PI * 5) * 0.24 * a; } },
  espia: { dur: 2600, w: B({ eyeWide: 0.6, browInnerUp: 0.5, mouthPress: 0.3 }), move(a, e, t, tg) { look(tg, Math.sin(e * Math.PI * 4) * 0.8 * a, 0); H.yaw = Math.sin(e * Math.PI * 4 - 0.6) * 0.1 * a; } },
};
const KEEP = ['eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight'];
const LIMIT = USED.map((n) => (/^(brow|mouth(Smile|Frown|Left|Right|Dimple|Stretch|Shrug)|noseSneer|cheekPuff|jaw(Left|Right|Forward))/.test(n) ? 1.35 : 1));      // pálpebra, olhar e queixo não podem passar de 1
// Nos modelos a sobrancelha anda só uns 2 mm, e a ponta de fora mais que a de dentro. O ganho abaixo dá curso de verdade
// e faz a ponta de dentro mandar, que é o que o olho lê como triste, surpreso ou bravo.
const GAIN = USED.map((n) => (n === 'browInnerUp' ? 2 : /^browOuterUp/.test(n) ? 1.3 : /^browDown/.test(n) ? 1.25 : 1));
const REST = { capita: 0.35 };                              // a sobrancelha da capitã nasce franzida; aqui ela relaxa
const SOFT = USED.map((n, i) => (KEEP.includes(n) ? -1 : i)).filter((i) => i >= 0);
function emote(p, kind, amp = 1, delay = 0, dur = 0, auto = false) {
  if (!p || !EMO[kind]) return;
  const now = performance.now(), e = p.emo, busy = e && now < e.at + e.dur;
  if (auto && busy && !e.auto) return;                                   // careta pedida pela pessoa não é atropelada
  if (busy && e.kind === kind && now > e.at) { e.dur = Math.max(e.dur, now - e.at + (dur || EMO[kind].dur) * 0.7); e.amp = Math.max(e.amp, Math.min(1, amp)); return; }   // a mesma de novo: estica
  p.emo = { kind, at: now + delay, dur: dur || EMO[kind].dur, amp: Math.min(1, amp), auto };
}
// Riso pega: quem está por perto ri junto, cada um no seu tempo e do seu tamanho.
function spread(from, kind) {
  for (const o of people.values()) {
    if (o === from || !o.online || o.live || Math.random() > 0.75) continue;
    emote(o, kind === 'riso' && Math.random() < 0.6 ? 'riso' : 'sorriso', 0.45 + Math.random() * 0.5, 250 + Math.random() * 900, 0, true);
  }
}
function feel(p, tg, now, t) {
  H.yaw = H.pitch = H.roll = H.bob = 0;
  const e = p.emo; if (!e) return;
  const x = now - e.at; if (x < 0) return; if (x > e.dur) { p.emo = null; return; }
  const D = EMO[e.kind]; let a = Math.min(1, x / (D.in || 160)) * Math.min(1, (e.dur - x) / (D.out || 450)); a = a * a * (3 - 2 * a) * e.amp;
  for (const i of SOFT) tg[i] *= 1 - a * 0.8;
  const big = e.auto ? 1.05 : 1.35;                       // careta pedida é caricata; a espontânea é contida
  for (const k in D.w) { const i = U[k], w = D.w[k] * a * (LIMIT[i] > 1 ? big : 1); if (tg[i] < w) tg[i] = w; }
  if (D.move) D.move(a, x / e.dur, t, tg, p);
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
// O rosto de quem fala, tirado só da voz: melodia nas sobrancelhas, força nos olhos, um jeito diferente a cada
// frase, um fecho ao terminar. E o riso: rajadas curtas e regulares, com a voz acima do normal.
function prosody(p, tg, now) {
  const j = p.jaw || 0;
  if (j > 0.25) { if (now - (p.lastLoud || 0) > 800) { p.phrase = now; p.att = Math.random(); p.attAmp = 0.5 + Math.random() * 0.5; p.skew = (Math.random() - 0.5) * 0.5; } p.lastLoud = now; p.loudAvg = (p.loudAvg === undefined ? j : p.loudAvg + (j - p.loudAvg) * 0.01); }
  const talking = now - (p.lastLoud || 0) < 350;
  if (p.wasTalking && !talking && now - (p.phrase || 0) > 1500 && Math.random() < 0.5) emote(p, ['sorrisinho', 'sorrisinho', 'aperto', 'aceno'][Math.floor(Math.random() * 4)], 0.7, 120, 0, true);     // o fecho da frase
  p.wasTalking = talking;
  if (now - (p.voiced || 0) > 220 && p.tone) p.tone *= 0.9;
  if (j > 0.32 && p.jawLow) { p.jawLow = false; (p.ons || (p.ons = [])).push(now); if (p.ons.length > 8) p.ons.shift(); p.skew = (Math.random() - 0.5) * 0.5; } else if (j < 0.12) p.jawLow = true;
  if (p.ons && p.ons.length >= 5) {
    const o = p.ons.slice(-5); let regular = now - o[4] < 400;
    for (let i = 1; i < 5 && regular; i++) { const d = o[i] - o[i - 1]; if (d < 130 || d > 340) regular = false; }
    if (regular && (p.tone || 0) > 0.2) { const fresh = !p.emo || p.emo.kind !== 'riso'; emote(p, 'riso', 0.9, 0, 1500, true); if (fresh) spread(p, 'riso'); }
  }
  if (!talking) return;
  const tone = p.tone || 0, k = clamp(j * 1.6), up = Math.max(0, tone) * 0.6 * k, add = (n, v) => { if (tg[U[n]] < v) tg[U[n]] = v; };
  add('browInnerUp', up); add('browOuterUpLeft', up * 0.8); add('browOuterUpRight', up * 0.8);
  if (tone < -0.25) { add('browDownLeft', -tone * 0.3 * k); add('browDownRight', -tone * 0.3 * k); }
  const hot = clamp((j - (p.loudAvg || 0.5) - 0.12) * 2.4);              // mais alto que o costume: empolgou
  add('eyeWideLeft', hot * 0.45); add('eyeWideRight', hot * 0.45); add('browOuterUpLeft', hot * 0.4); add('browOuterUpRight', hot * 0.4);
  const a = (p.attAmp || 0) * clamp((now - p.phrase) / 400), at = p.att || 1;
  if (at < 0.3) { add('mouthSmileLeft', 0.3 * a); add('mouthSmileRight', 0.3 * a); add('cheekSquintLeft', 0.2 * a); add('cheekSquintRight', 0.2 * a); }        // fala sorrindo
  else if (at < 0.45) { add('browDownLeft', 0.3 * a); add('browDownRight', 0.3 * a); add('eyeSquintLeft', 0.25 * a); add('eyeSquintRight', 0.25 * a); }       // fala sério
  else if (at < 0.6) { add('browOuterUpLeft', 0.5 * a); add('browDownRight', 0.25 * a); add('mouthLeft', 0.2 * a); }                                         // irônico
  else if (at < 0.7) { add('browInnerUp', 0.45 * a); add('mouthFrownLeft', 0.2 * a); add('mouthFrownRight', 0.2 * a); }                                      // queixoso
  // a boca não abre igual dos dois lados, e o lábio de baixo também trabalha
  const sk = (p.skew || 0) * k; add(sk > 0 ? 'mouthLeft' : 'mouthRight', Math.abs(sk) * 0.5); add(sk > 0 ? 'jawLeft' : 'jawRight', Math.abs(sk) * 0.3);
  add('mouthLowerDownLeft', j * 0.3); add('mouthLowerDownRight', j * 0.3);
}
// O que cada efeito da mesa de som provoca nos rostos.
const FX_FACE = { risada: ['riso', 'riso', 'sorriso'], aplausos: ['sorriso', 'sim', 'sorriso'], tambor: ['espia', 'surpresa'], trombone: ['triste', 'tedio', 'ai'], suspense: ['espia', 'espia', 'surpresa'],
  errou: ['ai', 'triste', 'riso'], acertou: ['surpresa', 'sorriso', 'sim'], grilos: ['tedio', 'espia', 'aperto'], buzina: ['susto'], vinheta: ['sorriso', 'sim'], volta: ['sorriso'] };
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

function animate(p, now, dt, speaker) {
  const t = now / 1000 + p.seed, tg = p.tg || (p.tg = new Float32Array(USED.length));
  tg.fill(0);
  let yaw = 0, pitch = 0, roll = 0, bob = Math.sin(t * 0.6) * 0.004;
  if (p.fake) Object.assign(p, p.fake(now)); else if (p.online) hear(p); else p.jaw = p.round = p.wide = 0;
  if (p.jaw > 0.2) p.spoke = now;
  const quiet = now - p.spoke;
  const face = p.me ? mine : (p.peer && p.peer.face);
  const faceAt = p.me ? mineAt : (p.peer && p.peer.faceAt) || 0;
  const live = p.online && Array.isArray(face) && now - faceAt < 1500;
  let mood = 'on';
  if (!p.online) mood = 'sono';
  else if (!live && quiet > SLEEP_MS) mood = 'sono';
  else if (!live && quiet > TIRED_MS) mood = 'cansado';

  if (mood === 'sono') {
    tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = 1;
    const breath = Math.sin(t * 0.55);
    pitch = 0.22 + breath * 0.025; roll = 0.13 * (p.seed % 2 < 1 ? 1 : -1); yaw = 0.08 * Math.sin(p.seed);
    tg[U.jawOpen] = 0.06 + Math.max(0, breath) * 0.1; bob = breath * 0.004;
    if (breath > 0.2 && !p.puff) { p.puff = true; puff(p, 1.6); } else if (breath < -0.2) p.puff = false;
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
    tg[U.eyeBlinkLeft] = p.me ? f[4] : f[3]; tg[U.eyeBlinkRight] = p.me ? f[3] : f[4];
    tg[U.browInnerUp] = tg[U.browOuterUpLeft] = tg[U.browOuterUpRight] = f[5];
    tg[U.browDownLeft] = tg[U.browDownRight] = f[6];
    tg[U.mouthSmileLeft] = tg[U.mouthSmileRight] = f[7]; tg[U.cheekSquintLeft] = tg[U.cheekSquintRight] = f[7] * 0.6;
    look(tg, f[8] * s * (1 - olha) + clamp((p.tg0[0] - p.yaw) * 1.9, -0.8, 0.8) * olha, f[9] * (1 - olha));
    tg[U.eyeWideLeft] = tg[U.eyeWideRight] = f[10]; tg[U.mouthPucker] = f[11]; tg[U.jawOpen] = f[12] || 0;
    if (f.length > 13) {                                 // o rosto completo da câmera: lados diferentes, careta, desdém, bico
      const g = (i) => f[i] || 0, L = (v) => Math.max(0, v * s), R = (v) => Math.max(0, -v * s);
      tg[U.mouthSmileLeft] = clamp(f[7] + L(g(13))); tg[U.mouthSmileRight] = clamp(f[7] + R(g(13)));
      tg[U.mouthFrownLeft] = tg[U.mouthFrownRight] = g(14); tg[U.noseSneerLeft] = tg[U.noseSneerRight] = g(15); tg[U.cheekPuff] = g(16);
      tg[U.mouthLeft] = L(g(17)); tg[U.mouthRight] = R(g(17)); tg[U.eyeSquintLeft] = tg[U.eyeSquintRight] = g(18); tg[U.mouthFunnel] = g(19);
      tg[U.browOuterUpLeft] = clamp(f[5] + L(g(20))); tg[U.browOuterUpRight] = clamp(f[5] + R(g(20))); tg[U.browDownLeft] = clamp(f[6] + R(g(20)) * 0.5); tg[U.browDownRight] = clamp(f[6] + L(g(20)) * 0.5);
      tg[U.mouthPressLeft] = tg[U.mouthPressRight] = g(21); tg[U.jawLeft] = L(g(22)); tg[U.jawRight] = R(g(22)); tg[U.mouthShrugUpper] = tg[U.mouthShrugLower] = g(23);
      tg[U.mouthUpperUpLeft] = tg[U.mouthUpperUpRight] = g(24); tg[U.mouthRollLower] = tg[U.mouthRollUpper] = g(25); tg[U.mouthStretchLeft] = tg[U.mouthStretchRight] = g(26);
    }
  } else {
    // Câmera desligada: vida própria. Fica quieta a maior parte do tempo; de vez em quando muda o olhar,
    // e a cabeça vai atrás dos olhos com atraso. Quem fala atrai a atenção, cada um no seu tempo.
    const tired = mood === 'cansado' ? clamp((quiet - TIRED_MS) / (SLEEP_MS - TIRED_MS)) : 0;
    const talking = p.jaw > 0.12, other = speaker && speaker !== p ? speaker : null;
    if ((other ? other.id : null) !== p.attn) {         // alguém começou ou parou de falar: reage daqui a pouco
      p.attn = other ? other.id : null;
      p.gazeUntil = Math.min(p.gazeUntil || 0, now + 220 + Math.random() * (other ? 900 : 1800) * (1 + tired * 2));
      if (other && Math.random() < 0.3) p.exp = { kind: 'brow', at: p.gazeUntil, dur: 900, amp: 0.3 };
      p.nodAt = now + 2500 + Math.random() * 3000;
    }
    if (now > (p.gazeUntil || 0)) {
      const r = Math.random();
      let hold = 1800 + Math.random() * 3800;
      if (other && r < 0.8) { p.gyaw = clamp((other.x - p.x) * 0.95, -0.62, 0.62); p.gpitch = clamp((p.y - other.y) * 0.55, -0.3, 0.3); hold = 2500 + Math.random() * 4500; }
      else if (talking ? r < 0.65 : r < 0.3) { p.gyaw = (Math.random() - 0.5) * 0.08; p.gpitch = (Math.random() - 0.5) * 0.05; }      // para quem assiste
      else { const a = talking ? 0.3 : 0.5; p.gyaw = (Math.random() - 0.5) * 2 * a * (1 - tired * 0.6); p.gpitch = (Math.random() - 0.45) * 0.26; if (other) hold = 700 + Math.random() * 1100; }
      p.gazeUntil = now + hold * (1 + tired * 1.5);
      if (Math.random() < 0.45 && dt < 0.09) p.blink = now;          // piscar ao mudar o olhar
    }
    // Quem ouve participa: um aceno, um meio sorriso, uma sobrancelha de dúvida de vez em quando.
    if (other && !talking && !tired && now > (p.nodAt || 0)) {
      p.nodAt = now + 3500 + Math.random() * 6500; const r = Math.random();
      if (r < 0.38) emote(p, 'aceno', 0.4 + Math.random() * 0.4, 0, 0, true); else if (r < 0.58) emote(p, 'sorrisinho', 0.6 + Math.random() * 0.4, 0, 1800, true); else if (r < 0.66) emote(p, 'duvida', 0.4, 0, 1600, true); else if (r < 0.72) emote(p, 'aperto', 0.6, 0, 0, true);
    }
    prosody(p, tg, now);
    if (now > p.blinkAt) { if (now - p.blinkAt < 250) p.blink = now; p.blinkAt = now + (Math.random() < 0.15 ? 320 : 2200 + Math.random() * 4800); }   // piscada perdida (aba parada) não vira olho fechado
    let lid = now - p.blink < 140 ? 1 : 0;
    yaw = (p.gyaw || 0) * 0.62 + Math.sin(t * 0.11) * 0.02;
    pitch = (p.gpitch || 0) * 0.6 + Math.sin(t * 0.087 + 1) * 0.015;
    roll = Math.sin(t * 0.071 + 4) * 0.02 - yaw * 0.08;
    look(tg, clamp(((p.gyaw || 0) - p.yaw) * 1.9, -0.8, 0.8), clamp((p.pitch - (p.gpitch || 0)) * 1.9, -0.6, 0.6));
    // Uma expressão pequena de vez em quando, diferente a cada vez.
    if (!p.expAt) p.expAt = now + 9000 + Math.random() * 30000;
    if (now > p.expAt && !tired) { p.exp = { kind: ['brow', 'smile', 'press', 'squint', 'smile', 'frown', 'sneer', 'puff'][Math.floor(Math.random() * 8)], at: now, dur: 1400 + Math.random() * 1800, amp: 0.2 + Math.random() * 0.2 }; p.expAt = now + 16000 + Math.random() * 34000; }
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
    tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = lid;
  }
  // Acabou de entrar: olhos arregalados, duas piscadas, e olha para os lados.
  if (p.wake && now - p.wake < 2600) {
    const w = now - p.wake, a = clamp(1 - w / 900);
    tg[U.eyeWideLeft] = tg[U.eyeWideRight] = Math.max(tg[U.eyeWideLeft], a); tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], a * 0.7);
    if ((w > 950 && w < 1080) || (w > 1250 && w < 1380)) tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = 1;
    if (!live && mood === 'on') { p.gyaw = w < 1500 ? 0 : w < 2050 ? -0.4 : 0.4; p.gpitch = 0; p.gazeUntil = Math.max(p.gazeUntil || 0, p.wake + 2600); }
  }
  p.live = live;
  H.yaw = H.pitch = H.roll = H.bob = 0;
  if (mood !== 'sono') { feel(p, tg, now, t); groove(p, tg, now, dt, mood === 'on' && !live); }
  bob += H.bob;
  // A boca é da voz. Nas sílabas fortes a cabeça acena de leve e as sobrancelhas sobem.
  if (p.jaw > 0) {
    tg[U.jawOpen] = Math.max(tg[U.jawOpen], p.jaw * 0.55);
    tg[U.mouthFunnel] = Math.max(tg[U.mouthFunnel], p.round * 0.6); tg[U.mouthPucker] = Math.max(tg[U.mouthPucker], p.round * 0.25);
    tg[U.mouthStretchLeft] = tg[U.mouthStretchRight] = p.wide * 0.22;
    tg[U.mouthUpperUpLeft] = tg[U.mouthUpperUpRight] = p.jaw * 0.22 + p.wide * 0.2;      // o lábio de cima sobe um pouco e mostra os dentes
    if (!live) { const hit = clamp((p.jaw - 0.55) * 2.2); pitch += hit * 0.045; roll += hit * (p.skew || 0) * 0.08; tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], hit * 0.3); }
  }
  // pálpebra fechando e olho apertado somam: juntos não passam de um olho fechado, senão o globo fura a pele
  for (const s of ['Left', 'Right']) { const b = U['eyeBlink' + s], q = U['eyeSquint' + s]; tg[b] = Math.min(1, tg[b]); tg[q] = Math.min(tg[q], Math.max(0, 0.95 - tg[b])); if (tg[b] + tg[q] > 0.8) tg[U['cheekSquint' + s]] = Math.min(tg[U['cheekSquint' + s]], 0.45); }
  const rest = REST[(p.head || '').split('~')[0]] || 0; if (rest) tg[U.browInnerUp] += rest * (1 - Math.min(1, tg[U.browDownLeft]));
  const k = 1 - Math.pow(0.0000004, dt), kh = 1 - Math.pow(0.002, dt);
  for (let i = 0; i < USED.length; i++) p.cur[i] += (Math.min(LIMIT[i], tg[i]) * (p.pintada ? 1 + (GAIN[i] - 1) * 0.15 : GAIN[i]) - p.cur[i]) * (i === U.jawOpen ? Math.min(1, k * 1.4) : k);
  for (const mesh of p.meshes) { const map = mesh.userData.map, inf = mesh.morphTargetInfluences; for (let i = 0; i < map.length; i++) if (map[i] >= 0) inf[map[i]] = p.cur[i]; }
  if (p.tongue) { const inn = 1 - clamp(p.cur[U.tongueOut] * 1.5), h = p.tongue.userData.home; p.tongue.position.set(h.x, h.y - 0.003 - inn * 0.011, h.z - 0.005 - inn * 0.016); }
  if (p.force) for (const mesh of p.meshes) for (const k in p.force) { const i = mesh.morphTargetDictionary[k]; if (i !== undefined) mesh.morphTargetInfluences[i] = p.force[k]; }
  p.yaw += (clamp(yaw, -0.9, 0.9) - p.yaw) * kh; p.pitch += (clamp(pitch, -0.45, 0.5) - p.pitch) * kh; p.roll += (clamp(roll, -0.4, 0.4) - p.roll) * kh;
  p.pivot.rotation.set(p.pitch + H.pitch, p.yaw + H.yaw, p.roll + H.roll, 'YXZ'); p.pivot.position.y = -0.24 + bob;
  p.pivot.updateMatrixWorld(true);
  p.clip.set(euler0, -(NECK + 0.24)).applyMatrix4(mat4.copy(p.pivot.matrixWorld));
  if (p.model && p.teethY !== null && p.teethY !== undefined) p.teethClip.set(euler0, -(p.teethY - 0.0006)).applyMatrix4(mat4.copy(p.model.matrixWorld));

  // Bolhas ao falar.
  if (p.jaw > 0.3 && Math.random() < dt * 5) puff(p, 0.5 + Math.random() * 1.1);
  for (const b of p.bubbles) if (b.userData.life > 0) { b.userData.life -= dt * 0.55; b.position.y += dt * 0.19; b.position.x += Math.sin(now / 130 + b.position.y * 40) * dt * 0.02; if (b.userData.life <= 0 || b.position.y > 0.1) { b.userData.life = 0; b.visible = false; } }

  // Poeira e água velha, pelo tempo fora.
  const days = p.online || p.lobby ? 0 : (Date.now() - p.since) / DAY;
  p.dustMat.opacity = clamp((days - DUST_FROM) / (DUST_FULL - DUST_FROM)) * 0.85;
  const old = clamp((days - YELLOW_FROM) / (YELLOW_FULL - YELLOW_FROM));
  // A luz do pote conta o estado: acesa para quem está na chamada, pulsando com a voz, quase apagada para quem saiu.
  const L = p.liquid.uniforms, speaking = p.jaw > 0.12, mutedNow = p.online && !(p.track || p.fake);
  L.uTint.value.copy(p.water).lerp(STALE, old); L.uGlow.value.copy(p.glow).lerp(STALE_GLOW, old);
  const want = p.online ? 1 + (speaking ? 0.1 + p.jaw * 0.22 : 0) : p.lobby ? 0.32 : 0.08 + old * 0.12;
  const stage = directing() && p.online && speaker ? (speaker === p ? 1.1 : 0.78) : 1;       // luz de palco no programa
  p.lit = p.lit === undefined ? want : p.lit + (want * stage - p.lit) * Math.min(1, dt * 7);
  L.uLight.value = p.lit;
  p.jarU.value.copy(L.uGlow.value).multiplyScalar(0.22 * Math.min(p.lit, 1.1));      // a voz pulsa no líquido, não estoura o rosto
  p.shadeU.value.set(p.online ? 1 : p.lobby ? 0.8 : 0.45, p.online ? 1 : p.lobby ? 0.8 : 0.5);
  p.padMat.color.copy(L.uGlow.value).multiplyScalar(0.85 * p.lit);
  p.poolMat.color.copy(L.uGlow.value).multiplyScalar(0.16 * p.lit);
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
  else if (quiet >= 60e3) text = (mood === 'sono' ? 'dormindo · ' : '') + span(quiet) + ' sem falar';
  if (text !== p.shown) { p.shown = text; p.time.textContent = text; }
  p.label.classList.toggle('fala', p.jaw > 0.12);
}
const euler0 = new THREE.Vector3(0, 1, 0);
function look(tg, x, y) {       // x: para a direita de quem olha a tela; y: para cima
  const r = Math.max(0, x), l = Math.max(0, -x);
  tg[U.eyeLookOutLeft] = r; tg[U.eyeLookInRight] = r; tg[U.eyeLookInLeft] = l; tg[U.eyeLookOutRight] = l;
  tg[U.eyeLookUpLeft] = tg[U.eyeLookUpRight] = Math.max(0, y); tg[U.eyeLookDownLeft] = tg[U.eyeLookDownRight] = Math.max(0, -y);
}
let floor = null, floorAt = 0, focusOn = false, focusK = 0, rainNow = 0;
const lookV = new THREE.Vector3(), focusV = new THREE.Vector3();
const WHITE = new THREE.Color(0xffffff);
function draw(now) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000 || 0.016); lastDraw = now;
  // Quem está com a palavra: o mais alto, e continua sendo por um instante depois de parar (pausas entre frases).
  let loud = null;
  for (const p of people.values()) if (p.online && (p.jaw || 0) > 0.12 && (!loud || p.jaw > loud.jaw)) loud = p;
  if (loud) { if (!floor || floor === loud || loud.jaw > (floor.jaw || 0) + 0.25) floor = loud; floorAt = now; }
  else if (floor && (now - floorAt > 1400 || !people.has(floor.id))) floor = null;
  const t = now / 1000, kit = parts().kit;
  kit.time.value = t;
  for (const p of people.values()) animate(p, now, dt, floor);
  animateProps(now, dt);
  if (directing()) direct(now);
  else {
    // Fora do programa a câmera respira de leve e acompanha um pouco o mouse: dá profundidade entre o móvel e a floresta.
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.5); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.5);
    const k = calm ? 0 : 1, sx = (Math.sin(t * 0.11) * 0.03 + mouse.x * 0.11) * k, sy = (Math.sin(t * 0.14 + 1) * 0.016 - mouse.y * 0.05) * k;
    camera.position.set(wide.pos.x + sx, wide.pos.y + sy, wide.pos.z); lookV.set(wide.look.x + sx * 0.25, wide.look.y + sy * 0.25, 0);
    // No camarim a câmera chega perto do meu pote, com a cabeça na parte de cima da tela (o painel fica embaixo).
    const mine = people.get('me'); focusK += ((focusOn && mine && mine.x !== undefined ? 1 : 0) - focusK) * Math.min(1, dt * 5);
    if (focusK > 0.002 && mine) { const e = focusK * focusK * (3 - 2 * focusK); camera.position.lerp(focusV.set(mine.x + 0.32, mine.y - 0.2, 2.25), e); lookV.lerp(focusV.set(mine.x, mine.y - 0.3, 0), e); }
    camera.lookAt(lookV);
    if (k) project();
  }
  if (now < shakeUntil && !calm) { const s = shakeAmp * (shakeUntil - now) / 500; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  if (flash.w > 0.003) flash.w *= Math.pow(0.02, dt); else flash.w = 0;
  if (post.finish) post.finish.uniforms.uFlash.value.copy(flash);
  if (debug.cam) { camera.position.set(debug.cam[0], debug.cam[1], debug.cam[2]); camera.lookAt(debug.cam[3], debug.cam[4], debug.cam[5]); }
  camera.updateMatrixWorld();
  upU.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  // O fundo e a luz acompanham a hora de quem assiste.
  const d = new Date(), hour = debug.hour !== undefined ? debug.hour : d.getHours() + d.getMinutes() / 60;
  camera.updateMatrixWorld();
  const wantRain = debug.rain !== undefined ? debug.rain : weatherAt(d); rainNow += (wantRain - rainNow) * Math.min(1, dt * 0.25);     // a chuva chega e vai embora aos poucos
  backdrop.update(now, hour, camera, show.brk ? 0.45 : 1, quality === 2 ? 0 : quality === 1 ? 2 : 3, rainNow);
  if (post.finish) post.finish.uniforms.uFade.value = clamp((now - startedAt - 250) / 1400);      // a cena abre saindo do escuro
  const sky = backdrop.sky, live = show.on && !show.brk, L = lights;
  // A luz da sala segue a hora: de dia entra claridade pela janela; à noite sobram a luz dos potes e o neon.
  L.hemi.intensity = sky.amb * (show.brk ? 0.6 : 1); L.hemi.color.copy(sky.fog).lerp(WHITE, 0.35);
  const closeUp = clamp(1.6 / Math.max(0.8, camera.position.z) - 0.15);                 // 0 no plano aberto, 1 no close
  L.key.intensity = 1.9 * sky.key * (live ? 1.08 : show.brk ? 0.4 : 1) * (1 - 0.38 * closeUp);   // de perto a mesma luz estouraria a pele
  L.rim.color.copy(sky.rim); L.rim.intensity = sky.rimI * 0.9;
  L.fill.intensity = 0.28 + sky.amb * 0.3;
  L.air.intensity += ((live ? 1.6 + Math.sin(t * 2.1) * 0.25 : 0) - L.air.intensity) * 0.1;
  if (props.mesa) L.air.position.set(props.mesa.g.position.x - 0.1, props.mesa.g.position.y + 0.3, 0.35);
  kit.glassU.uRimCol.value.copy(sky.rim).multiplyScalar(sky.rimI * 0.5); kit.glassU.uEnv.value.copy(sky.fog).lerp(WHITE, 0.45).multiplyScalar(0.55 + sky.amb);
  kit.glassU.uKeyCol.value.copy(L.key.color).multiplyScalar(0.6 + 0.5 * sky.key);
  strip().color.setRGB(1.5, 0.98, 0.5).multiplyScalar(show.brk ? 0.35 : 1);
  if (post.bloom) post.bloom.strength += ((0.5 - 0.3 * closeUp) - post.bloom.strength) * 0.2;   // de perto o halo ocuparia a tela toda
  if (neon) neon.update(now, state.big ? 0 : show.brk ? 0.5 : 1);
  for (const v of vines) v.update(t);
  for (const l of lamps) l.update(t, show.brk ? 0.35 : 1);
  if (xmas) xmas.update(t);
  if (motes) { motes.u.uTime.value = t; motes.u.uColor.value.copy(sky.light).lerp(WHITE, 0.5); }
  if (debug.cam === undefined || !debug.cam) emCena(now, dt);
  post.render(now);
}
// Qualidade: 2 é tudo ligado; 1 tira a suavização e desenha o fundo com metade da frequência; 0 tira brilho e sombras.
// Se a máquina não dá conta (menos de uns 20 quadros por segundo por alguns segundos), desce um nível sozinha e lembra disso.
let quality = 2, slow = 0, lastRaf = 0, startedAt = 0;
try { const q = localStorage.getItem('brains-qualidade'); if (q === '0' || q === '1') quality = Number(q); else if (q === null && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) quality = 1; } catch (_) { /* sem armazenamento */ }      // celular começa no nível médio
function setQuality(q, keep) {
  quality = Math.max(0, Math.min(2, q)); slow = 0;
  if (keep) { try { localStorage.setItem('brains-qualidade', String(quality)); } catch (_) { /* sem armazenamento */ } }
  if (!renderer) return;
  post.setLevel(quality); renderer.shadowMap.enabled = quality > 0; if (sun) sun.castShadow = quality > 0;
  scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  layoutSig = ''; arrange();
  log('qualidade da imagem: ' + ['leve', 'média', 'alta'][quality]);
}
function loop(now) {
  raf = requestAnimationFrame(loop);
  const gap = now - lastRaf; lastRaf = now;
  if (!document.hidden && gap < 1000 && now - startedAt > 9000 && quality > 0) { slow = gap > 50 ? slow + gap : Math.max(0, slow - gap * 2); if (slow > 4500) setQuality(quality - 1, true); }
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
  camera = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
  backdrop = createBackdrop(renderer); scene.add(backdrop.mesh);
  post = createPost(renderer, scene, camera);
  // Luz. Um ambiente de estúdio fraco só para os reflexos de metal; uma luz principal morna, de frente e de cima,
  // que faz as sombras; um preenchimento esverdeado; e o contraluz que vem da janela, da cor do céu daquela hora.
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.2; pmrem.dispose();
  const hemi = new THREE.HemisphereLight(0xbfe9e0, 0x07110e, 0.4); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffe4c4, 2.1); sun.position.set(-2.6, 3.6, 5.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 6; scene.add(sun);
  const fill = new THREE.DirectionalLight(0x7fe6d0, 0.4); fill.position.set(3, 0.6, 4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x9fd0ff, 1.2); rim.position.set(2.4, 2.2, -4); scene.add(rim);
  const air = new THREE.PointLight(0xff2a1f, 0, 2.4, 1.8); scene.add(air);          // o vermelho do NO AR
  lights = { hemi, key: sun, fill, rim, air };
  neon = createNeon(); scene.add(neon.group);
  vines = [createVines(7), createVines(23)]; for (const v of vines) scene.add(v.group);
  motes = createMotes(); scene.add(motes.points);
  lamps = [createLamp(1), createLamp(2)]; for (const l of lamps) scene.add(l.group);
  const today = new Date(); if (debug.natal || (today.getMonth() === 11 && today.getDate() >= 18 && today.getDate() <= 26)) { xmas = createXmas(); scene.add(xmas.group); }   // pisca-pisca na semana do Natal
  loader = loader || new GLTFLoader();
  resizer = new ResizeObserver(() => arrange()); resizer.observe(host);
  lastDraw = startedAt = performance.now();
  if (quality < 2) setQuality(quality);
  raf = requestAnimationFrame(loop);
}
function unmount() {
  cancelAnimationFrame(raf); raf = 0;
  unwatch();
  if (resizer) { resizer.disconnect(); resizer = null; }
  for (const p of [...people.values()]) drop(p);
  for (const k in props) { props[k].label.remove(); delete props[k]; }
  order = []; shelves = [];
  if (backdrop) { backdrop.dispose(); backdrop = null; }
  if (post) { post.dispose(); post = null; }
  if (renderer) { renderer.dispose(); renderer = null; }
  if (labels) labels.remove();
  if (host) { host.replaceChildren(); host.hidden = true; }
  scene = camera = canvas = labels = host = null; sun = null; shared = null; plankMats.clear(); lights = neon = motes = xmas = null; vines = []; lamps = []; layoutSig = '';
}

// ---------- câmera: só mede o rosto, nada sai daqui além dos números ----------
let landmarker = null, video = null, watchTimer = 0, mine = null, mineAt = 0, lastVideoTime = -1, lastSent = 0;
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
  lastVideoTime = -1;
  watchTimer = setInterval(measure, 66);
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
  const lid = (v) => clamp((v - 0.12) * 1.5), q = (v) => Math.round(v * 100) / 100;
  mine = [fe.y * 0.9, fe.x * 0.8, fe.z * 0.8, lid(s.eyeBlinkLeft), lid(s.eyeBlinkRight),
    clamp(Math.max(s.browInnerUp, (s.browOuterUpLeft + s.browOuterUpRight) / 2) * 1.5), clamp((s.browDownLeft + s.browDownRight) / 2 * 1.4),
    clamp(((s.mouthSmileLeft + s.mouthSmileRight) / 2 - 0.08) * 1.5),
    clamp(((s.eyeLookOutLeft + s.eyeLookInRight) - (s.eyeLookInLeft + s.eyeLookOutRight)) / 2 * 1.3, -1, 1),
    clamp(((s.eyeLookUpLeft + s.eyeLookUpRight) - (s.eyeLookDownLeft + s.eyeLookDownRight)) / 2 * 1.2, -1, 1),
    clamp((s.eyeWideLeft + s.eyeWideRight) / 2 * 1.6), clamp((s.mouthPucker - 0.25) * 1.4), clamp((s.jawOpen - 0.06) * 1.2),
    clamp((s.mouthSmileLeft - s.mouthSmileRight) * 1.6, -1, 1), clamp(((s.mouthFrownLeft + s.mouthFrownRight) / 2 - 0.04) * 3), clamp(((s.noseSneerLeft + s.noseSneerRight) / 2 - 0.02) * 6), clamp((s.cheekPuff - 0.05) * 3),
    clamp((s.mouthLeft - s.mouthRight) * 2.2, -1, 1), clamp(((s.eyeSquintLeft + s.eyeSquintRight) / 2 - 0.3) * 1.6), clamp((s.mouthFunnel - 0.08) * 1.6),
    clamp((s.browOuterUpLeft - s.browOuterUpRight) * 2.2, -1, 1), clamp(((s.mouthPressLeft + s.mouthPressRight) / 2 - 0.15) * 1.8), clamp((s.jawLeft - s.jawRight) * 2.5, -1, 1),
    clamp(((s.mouthShrugUpper + s.mouthShrugLower) / 2 - 0.2) * 1.6), clamp(((s.mouthUpperUpLeft + s.mouthUpperUpRight) / 2 - 0.1) * 1.4), clamp(((s.mouthRollLower + s.mouthRollUpper) / 2 - 0.15) * 1.6),
    clamp(((s.mouthStretchLeft + s.mouthStretchRight) / 2 - 0.1) * 1.6)].map(q);
  mineAt = now;
  if (api.onPose && now - lastSent > 80) { lastSent = now; api.onPose(mine); }
}

const slot = el('div', 'cena-slot');
const clockSlot = el('span', 'cena-relogio');
const api = { fx, redress() { for (const p of people.values()) if (/^t\d$/.test(lookOf(p.head).base)) dress(p); }, EMOTES: Object.keys(EMO),
  // Careta pedida por alguém (id vazio: eu). No programa, a câmera vai conferir.
  emote(id, kind) {
    let p = id ? people.get(id) : null; if (!id) for (const o of people.values()) if (o.me) p = o;
    if (!p || !EMO[kind]) return;
    emote(p, kind, 1); if (kind === 'riso') spread(p, 'riso');
    const now = performance.now();
    if (directing() && !palco.on && shot && shot.subj !== p && shot.kind !== 'abertura' && now - shot.at > 2500) { const sp = shot.speaker; cut('close', p, null, now, Math.min(3200, EMO[kind].dur + 800), { move: 'push' }); shot.speaker = sp; }
  },
  LOOKS, lookOf, cleanLook, makeLook, focus: (on) => { focusOn = !!on; }, debug, get quality() { return quality; }, setQuality: (q) => setQuality(q, true), slot, clockSlot, setProps, setShow, onShot: null, onAct: null, onLayout: null, onPalco: null, balao, tecla: () => { tecla = performance.now(); }, get palco() { return palco.on ? palco.mode : ''; }, get tvRect() { return tvRect; }, get termRect() { return termRect; }, get rola() { return state.rola; }, pause: () => { cancelAnimationFrame(raf); raf = 0; }, step: (now) => draw(now), get pose() { return mine; }, shot: (now) => { draw(now === undefined ? performance.now() : now); return canvas.toDataURL('image/jpeg', 0.88); }, CAST, mount, unmount, sync, merge, forget, onForget: null, shelf: shelfList, watch, unwatch, onPose: null, get mounted() { return !!renderer; }, get people() { return people; } };
T.cena = api;
window.dispatchEvent(new Event('brains-cena'));
