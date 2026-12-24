// A chamada como cena: uma prateleira de potes, uma cabeça por pessoa.
// Cada aparelho desenha a cena inteira. Pela rede só passam a voz (como antes) e, de quem está com a câmera
// ligada, uma dúzia de números por instante (giro da cabeça, olhos, sobrancelhas). Nenhum vídeo de rosto é enviado.
// A boca segue a voz de cada um, medida aqui mesmo no som que chega.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/jsm/environments/RoomEnvironment.js';

const T = (window.Telepatia = window.Telepatia || {});
const log = (text) => { if (T.log) T.log('cena', text); };

const CAST = { capita: 'A Capitã', forasteiro: 'O Forasteiro', cientista: 'A Cientista', viajante: 'A Viajante', diplomata: 'A Diplomata' };
const USED = ['eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight',
  'mouthSmileLeft', 'mouthSmileRight', 'cheekSquintLeft', 'cheekSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawOpen', 'mouthFunnel', 'mouthPucker',
  'mouthStretchLeft', 'mouthStretchRight', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight',
  'eyeLookDownLeft', 'eyeLookDownRight'];
const U = Object.fromEntries(USED.map((n, i) => [n, i]));

// Tempos do combinado.
const TIRED_MS = 5 * 60e3, SLEEP_MS = 15 * 60e3;          // sem falar: cansa, depois dorme
const DUST_FROM = 3, DUST_FULL = 14, YELLOW_FROM = 30, YELLOW_FULL = 60;   // dias fora
const DAY = 86400e3;
const SHELF_KEY = 'brains-prateleira';

const DX = 0.46, DY = 0.66, NECK = -0.275;
const WATER = new THREE.Color(0x49d6c4), STALE = new THREE.Color(0xc9b534);

let renderer, scene, camera, canvas, host, labels, loader, raf = 0, lastDraw = 0, resizer = null;
let audioCtx = null, shelves = [], shared = null;
const people = new Map();          // id -> pessoa na prateleira
const models = new Map();          // personagem -> promessa do arquivo
let order = [];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// ---------- memória da prateleira ----------
// Cada aparelho lembra quem já passou por aqui e quando foi visto pela última vez.
function readShelf() { try { const s = JSON.parse(localStorage.getItem(SHELF_KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (_) { return {}; } }
function remember(list) {
  const shelf = readShelf(), now = Date.now();
  for (const p of list) if (p.name && p.online !== false) { const k = p.name.toLowerCase(), old = shelf[k]; shelf[k] = { n: p.name, h: p.head, t: now }; if (old && old.d) shelf[k].d = old.d; }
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
    const gone = typeof s.d === 'number' && s.d > 0 && s.d <= now ? s.d : 0, next = !old || s.t > old.t ? { n: s.n.trim().slice(0, 32), h: CAST[s.h] ? s.h : 'capita', t: s.t } : { n: old.n, h: old.h, t: old.t };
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
function woodTexture(base, dark) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 150; i++) {                        // veios
    const y = Math.random() * 256, a = Math.random() * 0.2 + 0.04; g.strokeStyle = Math.random() < 0.7 ? `rgba(${dark},${a})` : `rgba(255,220,170,${a * 0.5})`; g.lineWidth = Math.random() * 2.2 + 0.4;
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 4 + (Math.random() - 0.5) * 2); g.stroke();
  }
  for (let i = 0; i < 5; i++) { const x = Math.random() * 512, y = Math.random() * 256; g.strokeStyle = `rgba(${dark},0.3)`; g.lineWidth = 1.2; for (let r = 3; r < 16; r += 4) { g.beginPath(); g.ellipse(x, y, r * 2.4, r, 0, 0, 7); g.stroke(); } }   // nós
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const lathe = (pts, seg = 56) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
function parts() {
  if (shared) return shared;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  shared = {
    base: lathe([[0, -0.385], [0.214, -0.385], [0.218, -0.378], [0.218, -0.366], [0.208, -0.358], [0.206, -0.328], [0.198, -0.318], [0.19, -0.306], [0, -0.306]]),
    ring: new THREE.TorusGeometry(0.181, 0.008, 12, 56),
    gasket: new THREE.TorusGeometry(0.1765, 0.006, 10, 56),
    collar: lathe([[0, -0.312], [0.102, -0.312], [0.1, -0.29], [0.088, -0.273], [0.081, -0.27], [0, -0.27]], 40),
    glass: lathe([[0.176, -0.3], [0.176, 0.1], [0.171, 0.135], [0.153, 0.165], [0.115, 0.19], [0.062, 0.204], [0.001, 0.208]]),
    water: new THREE.CylinderGeometry(0.166, 0.166, 0.4, 48, 1, true),
    surface: new THREE.CircleGeometry(0.166, 48),
    bolt: new THREE.CylinderGeometry(0.0065, 0.0065, 0.006, 8),
    led: new THREE.SphereGeometry(0.0075, 12, 8),
    bubble: new THREE.SphereGeometry(0.007, 10, 8),
    metal: std({ color: 0x2b3936, metalness: 0.85, roughness: 0.38 }),
    steel: std({ color: 0xb4c2bd, metalness: 1, roughness: 0.22 }),
    rubber: std({ color: 0x0c0e0d, metalness: 0, roughness: 0.9 }),
    // Vidro em duas camadas: um véu claro e, por cima, só os reflexos do ambiente.
    glassMat: new THREE.MeshBasicMaterial({ color: 0xe9fffb, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }),
    shineMat: std({ color: 0xffffff, metalness: 1, roughness: 0.04, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 3 }),
    bubbleMat: std({ color: 0xffffff, metalness: 1, roughness: 0.1, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 2 }),
    wood: std({ map: woodTexture('#4a2f1b', '20,10,4'), roughness: 0.62, metalness: 0.05 }),
    post: std({ color: 0x1b2422, metalness: 0.8, roughness: 0.45 }),
    dust: dustTexture(),
  };
  shared.dust.repeat.set(3, 1.5);
  return shared;
}
function buildJar(p) {
  const s = parts(), g = new THREE.Group();
  const add = (geo, mat, y, order) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (order) m.renderOrder = order; g.add(m); return m; };
  const base = add(s.base, s.metal, 0); base.castShadow = base.receiveShadow = true;
  add(s.ring, s.steel, -0.302).rotation.x = Math.PI / 2; add(s.gasket, s.rubber, -0.294).rotation.x = Math.PI / 2;
  add(s.collar, s.steel, 0).castShadow = true;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39, b = add(s.bolt, s.steel, -0.355); b.position.x = Math.sin(a) * 0.201; b.position.z = Math.cos(a) * 0.201; }
  p.ledMat = new THREE.MeshBasicMaterial({ color: 0x1d2624 });
  const led = add(s.led, p.ledMat, -0.342); led.position.z = 0.207;
  p.waterMat = new THREE.MeshBasicMaterial({ color: WATER.clone(), transparent: true, opacity: 0.24, toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
  add(s.water, p.waterMat, -0.1, 5);
  const top = add(s.surface, p.waterMat, 0.1, 5); top.rotation.x = -Math.PI / 2;
  add(s.glass, s.glassMat, 0, 6); add(s.glass, s.shineMat, 0, 7);
  p.dustMat = new THREE.MeshBasicMaterial({ map: s.dust, transparent: true, opacity: 0, depthWrite: false });
  add(s.glass, p.dustMat, 0, 8).scale.set(1.004, 1.002, 1.004);
  p.bubbles = [];
  for (let i = 0; i < 7; i++) { const b = add(s.bubble, s.bubbleMat, -1, 4); b.visible = false; b.userData = { life: 0 }; p.bubbles.push(b); }
  p.pivot = new THREE.Group(); p.pivot.position.y = -0.24; g.add(p.pivot);
  p.clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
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
  return root;
}
function loadModel(id) {
  if (!CAST[id]) id = 'capita';
  if (!models.has(id)) {
    models.set(id, new Promise((resolve, reject) => {
      loader.load('avatars/' + id + '.glb', (gltf) => resolve(measureHead(gltf.scene)), undefined, () => { models.delete(id); reject(new Error('não carregou ' + id)); });
    }));
  }
  return models.get(id);
}
async function dress(p) {
  const want = CAST[p.head] ? p.head : 'capita', token = (p.token = (p.token || 0) + 1);
  let src;
  try { src = await loadModel(want); } catch (err) { log(err.message); return; }
  if (p.token !== token || !people.has(p.id)) return;
  undress(p);
  const model = src.clone(true), at = src.userData.head;
  model.position.set(-at.x, 0.24 - at.top, -at.z);     // topo da cabeça na altura 0 do pote, centrada
  p.meshes = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const m = (o.material = o.material.clone()), n = m.name || o.name || '';
    if (/suit|shirt|dress|cloth|jacket|coat|sweater|blouse/i.test(n)) { o.visible = false; return; }
    if (o.morphTargetDictionary) { o.userData.map = USED.map((k) => o.morphTargetDictionary[k] ?? -1); o.morphTargetInfluences.fill(0); p.meshes.push(o); }
    // O arquivo marca tudo como translúcido; só pelos, cílios e córnea precisam disso.
    if (/high-poly|eye(?!b|l)/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.01; o.renderOrder = 1; }
    else if (/brow|lash/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.02; o.renderOrder = 2; }
    else if (/hair|ponytail|bob|afro|braid|long|short/i.test(n)) { m.transparent = false; m.alphaTest = 0.35; m.depthWrite = true; m.side = THREE.DoubleSide; }
    else { m.transparent = false; m.depthWrite = true; m.alphaTest = 0; m.side = THREE.FrontSide; }
    if (/teeth/i.test(n)) m.color.multiplyScalar(0.38);    // dentes brancos demais chamam mais atenção que a boca
    m.clippingPlanes = [p.clip];                       // o pote corta no pescoço
    m.needsUpdate = true;
  });
  p.model = model; p.dressed = want; p.pivot.add(model);
}
function undress(p) {
  if (!p.model) return;
  p.pivot.remove(p.model);
  p.model.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });   // malhas e texturas são do arquivo, que fica guardado
  p.model = null; p.meshes = [];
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
    p.analyser = audioCtx.createAnalyser(); p.analyser.fftSize = 512; p.analyser.smoothingTimeConstant = 0.45;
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
  if (!p.wave) { p.wave = new Float32Array(p.analyser.fftSize); p.noise = 0.004; }
  p.analyser.getFloatTimeDomainData(p.wave);
  let sum = 0; for (let i = 0; i < p.wave.length; i++) sum += p.wave[i] * p.wave[i];
  const rms = Math.sqrt(sum / p.wave.length);
  p.noise = rms < p.noise ? rms * 0.3 + p.noise * 0.7 : Math.min(0.03, p.noise * 1.0015 + 1e-6);      // desce rápido, sobe bem devagar
  const gate = Math.max(0.01, p.noise * 3), db = 20 * Math.log10(Math.max(rms, 1e-5) / gate);
  if (db <= 0) return;
  const loud = clamp(db / 20);                           // 20 dB acima do piso: boca toda aberta
  p.analyser.getByteFrequencyData(p.bins);
  const hz = audioCtx.sampleRate / 512, band = (a, b) => { let t = 0, i0 = Math.round(a / hz), i1 = Math.round(b / hz); for (let i = i0; i < i1; i++) t += Math.pow(10, (p.bins[i] / 255 * 70 - 100) / 20); return t / (i1 - i0); };
  const low = band(180, 700), mid = band(700, 2500), high = band(2500, 6000), all = low + mid + high + 1e-9;
  p.jaw = loud; p.round = clamp((low / all - 0.55) * 3) * loud; p.wide = clamp((high / all - 0.12) * 4) * loud;
}

// ---------- quem está na prateleira ----------
function sync(list) {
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
    p.plate.textContent = p.name; p.label.classList.toggle('fora', !p.online); p.label.classList.toggle('eu', p.me); p.label.classList.toggle('entrada', p.lobby);
    if (p.me && slot.parentNode !== p.label) p.label.append(slot);      // os controles ficam na base do meu pote
    if (p.dressed !== (CAST[p.head] ? p.head : 'capita')) dress(p);
    if (p.online) listen(p);
  }
  for (const [id, p] of people) if (!seen.has(id)) drop(p);
  order = all.map((x) => x.id);
  arrange();
}
function drop(p) {
  undress(p); p.token = -1;
  if (p.source) { try { p.source.disconnect(); } catch (_) { /* já solto */ } }
  scene.remove(p.jar); p.waterMat.dispose(); p.dustMat.dispose(); p.ledMat.dispose(); p.label.remove();
  people.delete(p.id);
}

// ---------- objetos da cena ----------
// Tudo 3D, na mesma luz dos potes, em cima de uma bancada embaixo das prateleiras:
// o terminal (chat), a TV (transmissão), o despertador (hora e tempo de chamada) e o rádio (música).
const props = {}, state = { inCall: false, tela: false, big: false, music: false, unread: 0 };
let desk = null, hover = null, tvRect = null;
const show = { on: false, brk: false };
function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t }; }
function box(g, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; }
function cyl(g, r1, r2, h, mat, x, y, z, seg = 24) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.position.set(x, y, z); g.add(m); return m; }
function stripes(w, h, a, b) { const k = canvasTex(64, 64); k.g.fillStyle = a; k.g.fillRect(0, 0, 64, 64); k.g.fillStyle = b; for (let y = 4; y < 64; y += 9) k.g.fillRect(4, y, 56, 4); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: k.t, roughness: 0.9 })); }
function rbox(g, w, h, d, mat, x, y, z, r = 0.012) { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
// Tela de tubo: levemente abaulada.
function crt(w, h, bulge) { const geo = new THREE.PlaneGeometry(w, h, 14, 10), pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / (w / 2), y = pos.getY(i) / (h / 2); pos.setZ(i, bulge * (1 - x * x) * (1 - y * y)); } geo.computeVertexNormals(); return geo; }
function knob(g, r, mat, rim, x, y, z) {
  const k = new THREE.Group(); k.position.set(x, y, z); g.add(k);
  const a = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.02, 28), mat); a.rotation.x = Math.PI / 2; a.castShadow = true; k.add(a);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.006, 28), rim); b.rotation.x = Math.PI / 2; b.position.z = -0.008; k.add(b);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(r * 0.16, r * 0.8, 0.002), rim); mark.position.set(0, r * 0.5, 0.0105); k.add(mark);
  return k;
}
function buildProps() {
  const M = (color, rough = 0.65, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const beige = M(0xd6ccb2, 0.55), beige2 = M(0xaaa087, 0.6), plastic = M(0x191a18, 0.4), cream = M(0xefe6cf, 0.5), steel = parts().steel, red = M(0xb5352b, 0.28, 0.35), brass = M(0xc9a45a, 0.3, 1);
  const walnut = new THREE.MeshStandardMaterial({ map: woodTexture('#6f4526', '30,14,5'), roughness: 0.5, metalness: 0.05 }), walnut2 = new THREE.MeshStandardMaterial({ map: woodTexture('#3d2413', '10,5,2'), roughness: 0.6 });
  const shine = parts().shineMat;
  const make = (name, act, tip) => { const g = new THREE.Group(); g.userData = { name, act, grow: 1 }; scene.add(g); const label = el('div', 'cena-label objeto'); label.append(el('span', 'cena-dica', tip)); labels.append(label); props[name] = { g, label, tip }; return g; };

  // Terminal: monitor de fósforo verde, de tubo, com teclado de teclas soltas.
  let g = make('chat', 'chat', 'Chat');
  rbox(g, 0.24, 0.03, 0.2, beige2, 0, 0.015, 0, 0.008); cyl(g, 0.05, 0.06, 0.022, beige2, 0, 0.04, 0);
  rbox(g, 0.31, 0.235, 0.21, beige, 0, 0.168, 0, 0.022); rbox(g, 0.272, 0.2, 0.014, plastic, 0, 0.175, 0.102, 0.016);
  const term = canvasTex(256, 176); props.chat.term = term;
  const scr = new THREE.Mesh(crt(0.236, 0.164, 0.007), new THREE.MeshBasicMaterial({ map: term.t })); scr.position.set(0, 0.175, 0.1095); g.add(scr);
  const gl = new THREE.Mesh(crt(0.236, 0.164, 0.007), shine); gl.position.set(0, 0.175, 0.1105); g.add(gl);
  for (let i = 0; i < 7; i++) box(g, 0.012, 0.004, 0.11, plastic, -0.09 + i * 0.03, 0.2855, -0.01);                   // respiros em cima
  rbox(g, 0.05, 0.01, 0.004, brass, -0.1, 0.064, 0.106, 0.003);
  const pled = new THREE.Mesh(new THREE.CircleGeometry(0.005, 12), new THREE.MeshBasicMaterial({ color: 0x143322 })); pled.position.set(0.12, 0.064, 0.1062); g.add(pled); props.chat.led = pled;
  const kb = new THREE.Group(); kb.position.set(0, 0.012, 0.2); kb.rotation.x = 0.13; g.add(kb);
  rbox(kb, 0.3, 0.02, 0.105, beige, 0, 0, 0, 0.007);
  const keyGeo = new RoundedBoxGeometry(0.0185, 0.008, 0.0185, 2, 0.003), keysMesh = new THREE.InstancedMesh(keyGeo, cream, 53), m4 = new THREE.Matrix4(); let ki = 0;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) { m4.makeTranslation(-0.132 + c * 0.022 + (r % 2) * 0.005, 0.013, -0.037 + r * 0.022); keysMesh.setMatrixAt(ki++, m4); }
  m4.makeScale(5.5, 1, 1).setPosition(0, 0.013, 0.051); keysMesh.setMatrixAt(ki, m4); kb.add(keysMesh);

  // TV de tubo, de madeira. A tela é um retângulo onde o app encaixa a transmissão.
  g = make('tv', 'tv', 'TV: transmitir a tela');
  rbox(g, 0.46, 0.25, 0.22, walnut, 0, 0.145, 0, 0.022);
  for (const [x, z] of [[-0.18, 0.07], [0.18, 0.07], [-0.18, -0.07], [0.18, -0.07]]) cyl(g, 0.012, 0.007, 0.022, plastic, x, 0.011, z, 12);
  rbox(g, 0.374, 0.236, 0.016, plastic, -0.04, 0.145, 0.106, 0.022);
  const tvs = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.215), new THREE.MeshBasicMaterial({ color: 0x060d0b })); tvs.position.set(-0.04, 0.145, 0.1145); g.add(tvs); props.tv.screen = tvs;
  const tgl = new THREE.Mesh(crt(0.35, 0.215, 0.004), shine); tgl.position.set(-0.04, 0.145, 0.115); g.add(tgl); props.tv.glass = tgl;
  rbox(g, 0.064, 0.236, 0.014, walnut2, 0.19, 0.145, 0.105, 0.01);
  props.tv.knobs = [0.228, 0.183].map((y) => knob(g, 0.017, cream, steel, 0.19, y, 0.121));
  for (let i = 0; i < 7; i++) rbox(g, 0.046, 0.005, 0.006, brass, 0.19, 0.142 - i * 0.012, 0.113, 0.002);
  rbox(g, 0.04, 0.009, 0.003, brass, -0.04, 0.0335, 0.1115, 0.002);
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.006, 14), new THREE.MeshBasicMaterial({ color: 0x551111 })); led.position.set(0.19, 0.043, 0.1125); g.add(led); props.tv.led = led;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), plastic); dome.position.set(0, 0.27, -0.03); g.add(dome);
  for (const sgn of [-1, 1]) { const a = cyl(g, 0.0028, 0.0028, 0.26, steel, sgn * 0.066, 0.4, -0.03, 8); a.rotation.z = -sgn * 0.5; const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), steel); tip.position.set(sgn * 0.128, 0.514, -0.03); g.add(tip); }

  // Despertador de sino: a hora de verdade nos ponteiros.
  g = make('clock', null, '');
  const body = cyl(g, 0.088, 0.088, 0.062, red, 0, 0.118, 0, 48); body.rotation.x = Math.PI / 2; body.castShadow = true;
  const rimT = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 12, 48), steel); rimT.position.set(0, 0.118, 0.031); g.add(rimT);
  const face = canvasTex(256, 256), fg = face.g;
  fg.fillStyle = '#f3ebd6'; fg.beginPath(); fg.arc(128, 128, 128, 0, 7); fg.fill(); fg.fillStyle = '#2b1b0f'; fg.strokeStyle = '#2b1b0f'; fg.font = 'bold 30px Georgia, serif'; fg.textAlign = 'center'; fg.textBaseline = 'middle';
  for (let n = 1; n <= 12; n++) { const a = n * Math.PI / 6; fg.fillText(String(n), 128 + Math.sin(a) * 92, 130 - Math.cos(a) * 92); }
  for (let n = 0; n < 60; n++) { const a = n * Math.PI / 30, r0 = n % 5 ? 118 : 112; fg.lineWidth = n % 5 ? 1.5 : 3.5; fg.beginPath(); fg.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0); fg.lineTo(128 + Math.sin(a) * 124, 128 - Math.cos(a) * 124); fg.stroke(); }
  face.t.needsUpdate = true;
  const fm = new THREE.Mesh(new THREE.CircleGeometry(0.079, 48), new THREE.MeshBasicMaterial({ map: face.t })); fm.position.set(0, 0.118, 0.0315); g.add(fm);
  props.clock.hands = [[0.009, 0.042, 0x22150b], [0.006, 0.062, 0x22150b], [0.003, 0.068, 0xd0453a]].map(([w, len, color], n) => {
    const pv = new THREE.Group(); pv.position.set(0, 0.118, 0.033 + n * 0.0012); const geo = new THREE.BoxGeometry(w, len, 0.001); geo.translate(0, len / 2 - 0.006, 0);
    pv.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }))); g.add(pv); return pv;
  });
  const capMat = shine.clone(); capMat.opacity = 0.05;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.079, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), capMat); cap.rotation.x = Math.PI / 2; cap.scale.z = 0.14; cap.position.set(0, 0.118, 0.037); g.add(cap);   // vidro
  for (const sgn of [-1, 1]) {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.036, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), steel); bell.position.set(sgn * 0.052, 0.203, 0); bell.rotation.z = -sgn * 0.5; bell.castShadow = true; g.add(bell);
    const stem = cyl(g, 0.004, 0.004, 0.03, steel, sgn * 0.04, 0.2, 0, 8); stem.rotation.z = -sgn * 0.5;
    const foot = cyl(g, 0.008, 0.005, 0.055, steel, sgn * 0.058, 0.024, 0.005, 10); foot.rotation.z = sgn * 0.45; foot.castShadow = true;
  }
  cyl(g, 0.0035, 0.0035, 0.05, steel, 0, 0.228, 0, 8); const hammer = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), steel); hammer.position.set(0, 0.252, 0); g.add(hammer);
  const hand = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 8, 20, Math.PI), steel); hand.position.set(0, 0.255, 0); g.add(hand);

  // Rádio de madeira com alça, tecido no alto-falante e dial iluminado.
  g = make('radio', 'radio', 'Rádio: música');
  rbox(g, 0.36, 0.2, 0.13, walnut, 0, 0.115, 0, 0.022);
  for (const x of [-0.13, 0.13]) rbox(g, 0.045, 0.016, 0.1, plastic, x, 0.008, 0, 0.005);
  const cloth = canvasTex(128, 128); cloth.g.fillStyle = '#3a2a18'; cloth.g.fillRect(0, 0, 128, 128); cloth.g.strokeStyle = 'rgba(214,180,120,.35)'; cloth.g.lineWidth = 1;
  for (let k = 0; k < 128; k += 4) { cloth.g.beginPath(); cloth.g.moveTo(k, 0); cloth.g.lineTo(k, 128); cloth.g.moveTo(0, k); cloth.g.lineTo(128, k); cloth.g.stroke(); } cloth.t.needsUpdate = true;
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.15), new THREE.MeshStandardMaterial({ map: cloth.t, roughness: 1 })); sp.position.set(-0.08, 0.115, 0.0655); g.add(sp);
  for (let i = 0; i < 6; i++) rbox(g, 0.164, 0.006, 0.008, walnut2, -0.08, 0.055 + i * 0.024, 0.068, 0.003);
  rbox(g, 0.136, 0.058, 0.008, plastic, 0.09, 0.158, 0.064, 0.008);
  const dialTex = canvasTex(256, 96), dg = dialTex.g; dg.fillStyle = '#f0e2b8'; dg.fillRect(0, 0, 256, 96); dg.fillStyle = dg.strokeStyle = '#3d2817'; dg.font = 'bold 18px Georgia, serif'; dg.textAlign = 'center';
  for (let k = 0; k <= 24; k++) { dg.lineWidth = k % 4 ? 1 : 2.5; dg.beginPath(); dg.moveTo(16 + k * 9.3, 60); dg.lineTo(16 + k * 9.3, k % 4 ? 72 : 80); dg.stroke(); if (k % 4 === 0) dg.fillText(String(54 + k * 4), 16 + k * 9.3, 44); } dialTex.t.needsUpdate = true;
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.122, 0.044), new THREE.MeshStandardMaterial({ map: dialTex.t, emissive: 0xffc860, emissiveMap: dialTex.t, emissiveIntensity: 0, roughness: 0.6 })); dial.position.set(0.09, 0.158, 0.0685); g.add(dial); props.radio.dial = dial;
  props.radio.needle = box(g, 0.0025, 0.044, 0.002, new THREE.MeshBasicMaterial({ color: 0xd0453a }), 0.09, 0.158, 0.07);
  props.radio.knobs = [0.058, 0.122].map((x) => knob(g, 0.021, cream, brass, x, 0.078, 0.076));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.006, 10, 32, Math.PI), steel); handle.position.set(0, 0.212, 0); handle.castShadow = true; g.add(handle);
  const ant = new THREE.Group(); ant.position.set(0.15, 0.215, -0.04); ant.rotation.z = -0.5; g.add(ant); props.radio.ant = ant;
  cyl(ant, 0.0035, 0.0035, 0.16, steel, 0, 0.08, 0, 8); cyl(ant, 0.0022, 0.0022, 0.15, steel, 0, 0.235, 0, 8); const tip2 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), steel); tip2.position.y = 0.312; ant.add(tip2);
  // Mesa de som do programa: dez botões de efeito, o botão vermelho que põe o programa no ar e o do intervalo.
  g = make('mesa', null, '');
  const deck = new THREE.Group(); deck.position.set(0, 0.058, 0); deck.rotation.x = 0.5; g.add(deck);
  rbox(g, 0.46, 0.03, 0.2, plastic, 0, 0.015, -0.005, 0.01); rbox(deck, 0.46, 0.03, 0.21, M(0x24282a, 0.45, 0.3), 0, 0, 0, 0.01);
  const colors = [0xff5d73, 0xffb347, 0xffe45c, 0x7dffe0, 0x6ec1ff, 0xb48cff, 0xff8fc7, 0x9be37a, 0xf0e2b8, 0xff7a45];
  props.mesa.pads = (T.sons ? T.sons.lista : []).slice(0, 10).map((fx, i) => {
    const pad = rbox(deck, 0.052, 0.016, 0.052, M(colors[i], 0.4), -0.185 + (i % 5) * 0.064, 0.021, -0.045 + Math.floor(i / 5) * 0.066, 0.006);
    const k = canvasTex(64, 64); k.g.font = '40px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; k.g.textAlign = 'center'; k.g.textBaseline = 'middle'; k.g.fillText(fx.icone, 32, 35); k.t.needsUpdate = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), new THREE.MeshBasicMaterial({ map: k.t, transparent: true })); face.rotation.x = -Math.PI / 2; face.position.y = 0.0085; pad.add(face);
    pad.userData = { act: 'sfx:' + fx.id, tip: fx.nome + ' (tecla ' + ((i + 1) % 10) + ')', rest: 0.021, press: 0 };
    return pad;
  });
  const go = cyl(deck, 0.036, 0.04, 0.03, M(0xd0221c, 0.3, 0.1), 0.172, 0.03, -0.04, 32); go.castShadow = true; go.userData = { act: 'show', tip: 'Começar o programa', rest: 0.03, press: 0 }; props.mesa.go = go;
  cyl(deck, 0.044, 0.044, 0.012, steel, 0.172, 0.017, -0.04, 32);
  const brk = rbox(deck, 0.07, 0.016, 0.04, M(0xffe45c, 0.4), 0.172, 0.021, 0.05, 0.006); brk.userData = { act: 'break', tip: 'Intervalo comercial', rest: 0.021, press: 0 }; props.mesa.brk = brk;
  const sign = canvasTex(256, 80); props.mesa.sign = sign;
  rbox(g, 0.17, 0.06, 0.03, plastic, -0.1, 0.2, -0.085, 0.008); cyl(g, 0.004, 0.004, 0.1, steel, -0.16, 0.125, -0.085, 8); cyl(g, 0.004, 0.004, 0.1, steel, -0.04, 0.125, -0.085, 8);
  const lit = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.046), new THREE.MeshBasicMaterial({ map: sign.t, toneMapped: false })); lit.position.set(-0.1, 0.2, -0.0695); g.add(lit);
  paintSign();
  props.clock.label.append(clockSlot);
  paintTerm(true);
}
function paintSign() {
  const k = props.mesa && props.mesa.sign; if (!k) return;
  const on = show.on && !show.brk, g = k.g;
  g.fillStyle = on ? '#ff2a1f' : '#2a0c0a'; g.fillRect(0, 0, 256, 80); g.fillStyle = on ? '#fff' : '#5c2a26'; g.font = 'bold 50px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(show.brk ? 'INTERVALO' : 'NO AR', 128, 44, 236); k.t.needsUpdate = true;
}
function paintTerm(cursor) {
  const t = props.chat && props.chat.term; if (!t) return;
  const g = t.g; g.fillStyle = state.inCall ? '#04160d' : '#030806'; g.fillRect(0, 0, 256, 176);
  if (state.inCall) {
    g.fillStyle = '#5dffae'; g.font = 'bold 30px ui-monospace, Consolas, monospace'; g.textBaseline = 'top';
    if (state.unread) { g.fillText(state.unread > 99 ? '99+' : String(state.unread), 18, 22); g.font = 'bold 22px ui-monospace, Consolas, monospace'; g.fillText(state.unread === 1 ? 'nova' : 'novas', 18, 60); g.font = 'bold 30px ui-monospace, Consolas, monospace'; }
    g.fillText('>', 18, state.unread ? 110 : 30); if (cursor) g.fillRect(46, state.unread ? 132 : 52, 20, 6);
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < 176; y += 4) g.fillRect(0, y, 256, 1);
  }
  t.t.needsUpdate = true;
}
function setProps(patch) { const was = state.big + '|' + state.tela; Object.assign(state, patch); paintTerm(true); if (was !== state.big + '|' + state.tela) arrange(); }
let blink = 0;
function animateProps(now, dt) {
  if (!props.clock) return;
  const d = new Date(), sec = d.getSeconds(), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
  [hr * 30, min * 6, sec * 6].forEach((deg, n) => { props.clock.hands[n].rotation.z = -THREE.MathUtils.degToRad(deg); });
  const b = Math.floor(now / 500) % 2; if (b !== blink) { blink = b; paintTerm(!!b); }
  const r = props.radio, on = state.music && state.inCall, t = now / 1000;
  r.dial.material.emissiveIntensity += ((on ? 0.7 : 0) - r.dial.material.emissiveIntensity) * 0.1;
  r.needle.position.x = 0.085 + (on ? Math.sin(t * 0.7) * 0.045 : -0.03);
  r.g.position.y = r.baseY + (on ? Math.abs(Math.sin(t * 6.2)) * 0.008 : 0);          // pula no ritmo
  r.ant.rotation.z = -0.5 + (on ? Math.sin(t * 12.4) * 0.05 : 0);
  if (on) r.knobs[0].rotation.z = Math.sin(t * 0.7) * 1.2;
  props.chat.led.material.color.setHex(state.inCall ? 0x4dff9a : 0x143322);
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
  const h = state.inCall ? pick(e) : null;
  if ((h && h.p) !== (hover && hover.p) || (h && h.part) !== (hover && hover.part)) { if (hover) hover.p.label.classList.remove('mostra'); hover = h; if (h) { h.p.label.firstChild.textContent = h.tip; h.p.label.classList.add('mostra'); } }
  document.documentElement.style.cursor = hover ? 'pointer' : '';
});
addEventListener('click', (e) => { const h = state.inCall ? pick(e) : null; if (!h) return; if (h.part) h.part.userData.press = performance.now(); if (api.onAct) api.onAct(h.act); });

const plankMats = new Map();
function plankMat(wide) { const k = Math.round(wide * 4); if (!plankMats.has(k)) { const m = parts().wood.clone(); m.map = m.map.clone(); m.map.repeat.set(wide * 0.9, 1); m.map.needsUpdate = true; plankMats.set(k, m); } return plankMats.get(k); }
let sun = null;
// ---------- arrumação ----------
// De cima para baixo: a TV em close (quando há transmissão), as prateleiras de potes e a bancada dos objetos.
const DESK = 0.5, TV_BIG = 2.2, TV_W = 0.46, TV_H = 0.27;
function arrange() {
  if (!renderer || !host) return;
  if (!props.chat) buildProps();
  const w = host.clientWidth || 1, h = host.clientHeight || 1, n = Math.max(1, order.length);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  const aspect = w / h, fov = 24, tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const tvBlock = state.big ? TV_BIG + 0.2 : 0, tvWide = state.big ? TV_W * (TV_BIG / TV_H) + 0.1 : 0, room = Math.min(0.12, 30 / h);
  // Entre uma prateleira e a de baixo precisa caber a plaquinha com os botões: o vão é medido em pixels,
  // então depende do tamanho final dos potes. Três passadas bastam.
  // Com a TV em close não sobra altura para a bancada: os objetos sobem para as pontas da última prateleira.
  const deskH = state.big ? 0 : DESK, rowWide = (c) => (state.big ? c * DX + 2.2 : Math.max(c * DX + 0.3, 2.45));
  let cols = 1, best = 1e9, gap = 0.14, rowH = DY, total = 1;
  for (let pass = 0; pass < 3; pass++) {
    rowH = DY + gap; cols = 1; best = 1e9;
    for (let c = 1; c <= Math.min(n, 8); c++) {         // a grade que deixa os potes maiores
      const r = Math.ceil(n / c), tall = tvBlock + r * rowH + deskH + 0.07, wide = Math.max(rowWide(c), tvWide);
      const need = Math.max(tall / 2 / (1 - room), (wide + 0.3) / 2 / aspect);      // folga: o que está na frente da bancada aparece maior
      if (need < best - 1e-6) { best = need; cols = c; total = tall; }
    }
    gap = 78 * (2 * best * 1.04 / h);
  }
  const rows = Math.ceil(n / cols);
  camera.fov = fov; camera.aspect = aspect;
  const dist = best / tan * 1.04, drop = room * dist * tan;
  camera.position.set(0, 0.03 - drop, dist); camera.lookAt(0, -drop, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  wide.pos.copy(camera.position); wide.look.set(0, -drop, 0); shot = null;
  for (const s of shelves) scene.remove(s);
  shelves = [];
  const v = new THREE.Vector3(), px = (x, y, z) => { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; };
  let top = total / 2 - 0.07;
  const tvTop = top; top -= tvBlock;
  const wideRow = rowWide(cols);
  order.forEach((id, i) => {
    const p = people.get(id); if (!p) return;
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, c = i - r * cols;
    p.x = (c - (inRow - 1) / 2) * DX; p.y = top - r * rowH - 0.2;
    p.jar.position.set(p.x, p.y, 0);
    const [lx, ly] = px(p.x, p.y - 0.4, 0.2);
    p.label.style.left = (p.me ? clamp(lx, Math.min(150, w / 2), Math.max(w - 150, w / 2)) : lx) + 'px';      // meus botões não podem sair da tela
    p.label.style.top = ly + 'px';
    p.label.style.fontSize = clamp(h / ((rows + 1) * 26), 10, 15) + 'px';
  });
  for (let r = 0; r < rows; r++) {
    const plank = new THREE.Mesh(new RoundedBoxGeometry(wideRow, 0.04, 0.54, 2, 0.008), plankMat(wideRow));
    plank.position.set(0, top - r * rowH - 0.6025, 0); plank.receiveShadow = plank.castShadow = true; scene.add(plank); shelves.push(plank);
  }
  // Bancada dos objetos.
  const deskY = state.big ? top - (rows - 1) * rowH - 0.5825 : top - rows * rowH - (DESK - 0.14);
  if (!state.big) { desk = new THREE.Mesh(new RoundedBoxGeometry(wideRow, 0.06, 0.7, 2, 0.01), plankMat(wideRow)); desk.position.set(0, deskY - 0.03, 0.06); desk.receiveShadow = true; scene.add(desk); shelves.push(desk); }
  // Montantes de metal atrás, segurando as prateleiras.
  const bottom = (state.big ? top - (rows - 1) * rowH - 0.6 : deskY) - 0.1, high = top - 0.05 - bottom;
  for (const sgn of [-1, 1]) { const post = new THREE.Mesh(new RoundedBoxGeometry(0.035, high, 0.035, 2, 0.006), parts().post); post.position.set(sgn * (wideRow / 2 - 0.06), bottom + high / 2, -0.26); post.castShadow = true; scene.add(post); shelves.push(post); }
  if (sun) { const c = sun.shadow.camera, half = Math.max(wideRow, tvWide) / 2 + 0.5; c.left = -half; c.right = half; c.top = total / 2 + 0.6; c.bottom = -total / 2 - 0.6; c.near = 0.1; c.far = 14; c.updateProjectionMatrix(); }
  const place = (k, x, y, size) => { const p = props[k]; p.size = size; p.baseY = y; p.g.userData.grow = size; p.g.position.set(x, y, state.big && k !== 'tv' ? 0 : 0.05); const [lx, ly] = px(x, y - 0.03, 0.4); p.label.style.left = lx + 'px'; p.label.style.top = ly + 'px'; };
  const edge = wideRow / 2;
  place('chat', -edge + 0.22, deskY, 1); place('radio', edge - 0.22, deskY, 1); place('clock', edge - 0.53, deskY, 1);
  place('mesa', state.big ? -edge + 0.66 : 0.165, deskY, 1);
  if (state.big) place('tv', 0, tvTop - 0.07 - TV_BIG, TV_BIG / TV_H); else place('tv', -edge + 0.72, deskY, 1);
  // Onde a tela da TV cai na janela, para o app encaixar a transmissão em cima.
  const tv = props.tv; tv.g.scale.setScalar(tv.size); tv.g.updateMatrixWorld(true);
  const corner = (sx, sy) => { v.set(sx * 0.175, sy * 0.1075, 0).applyMatrix4(tv.screen.matrixWorld).project(camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; };
  const a = corner(-1, 1), b = corner(1, -1), box0 = host.getBoundingClientRect();
  tvRect = { left: box0.left + a[0], top: box0.top + a[1], width: b[0] - a[0], height: b[1] - a[1] };
  if (api.onLayout) api.onLayout();
}

// ---------- programa: o diretor de cortes ----------
// Com o programa no ar, a câmera deixa de ser fixa: close em quem fala, reação de quem ouve, plano aberto,
// outro ângulo. Corte seco entre um plano e outro; dentro do plano, a câmera só se aproxima devagar.
const wide = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
let shot = null, lastFloor = null, floorSince = 0, lastSpeaker = null;
const directing = () => show.on && !show.brk && !state.big && !!camera;
function setShow(patch) {
  const was = directing(); Object.assign(show, patch); paintSign();
  if (was !== directing()) { shot = null; if (!directing() && camera) { camera.position.copy(wide.pos); camera.lookAt(wide.look); if (api.onShot) api.onShot('fora', '', false); arrange(); } }
}
// Regras tiradas de como se dirige programa de entrevista e podcast com várias câmeras:
//  - poucas posições de câmera e sempre as mesmas (uma fechada e uma média por pessoa, mais o plano aberto);
//  - cada pessoa é filmada sempre do mesmo lado, o de dentro, para ninguém "trocar de lado" na tela;
//  - a câmera fica em quem fala; não corta para quem só soltou um "aham";
//  - nenhum plano dura menos que alguns segundos; fala longa segura o plano e só de vez em quando abre uma reação;
//  - muita gente falando junto ou troca rápida: plano aberto;
//  - na mesma pessoa, só troca de plano mudando bem o tamanho do quadro.
const PACE = { take: 1500, min: 4000, hold: [9000, 15000], react: [3000, 4200], wideHold: [6000, 9000], tour: [6000, 9000] };
const between = ([a, b]) => a + Math.random() * (b - a);
let swaps = [], overlap = 0;
function cut(kind, p, q, now, dur) {
  const t12 = Math.tan(THREE.MathUtils.degToRad(12)), aspect = camera.aspect;
  if (kind === 'aberto' || !p) shot = { kind: 'aberto', subj: null, at: now, dur: dur || between(PACE.wideHold), a: wide.pos.clone(), b: wide.pos.clone().lerp(wide.look, 0.04), look: wide.look.clone() };
  else {
    const c = new THREE.Vector3(p.x, p.y - 0.115, 0);
    let half = kind === 'close' ? 0.21 : 0.33;                                  // meia altura do quadro, em metros
    if (q) { c.set((p.x + q.x) / 2, (p.y + q.y) / 2 - 0.1, 0); half = Math.max(0.33, (Math.abs(p.x - q.x) + 0.52) / 2 / aspect, (Math.abs(p.y - q.y) + 0.64) / 2); }
    half = Math.max(half, 0.19 / aspect);                                       // janela estreita: não corta o rosto
    // Lado fixo: a câmera fica do lado de dentro da prateleira. Quem está no meio é filmado de frente.
    const side = Math.abs(p.x) < 0.1 ? 0 : -Math.sign(p.x), ang = q ? 0 : side * (kind === 'close' ? 0.3 : 0.2);
    const d = half / t12, a = new THREE.Vector3(c.x + Math.sin(ang) * d, c.y + 0.03, Math.cos(ang) * d);
    shot = { kind, subj: p, at: now, dur, a, b: a.clone().lerp(c, 0.045), look: c };
  }
  if (api.onShot) api.onShot(shot.kind, shot.subj ? shot.subj.name : '', !!(shot.subj && !shot.subj.online));
}
function direct(now) {
  const sp = floor && floor.online ? floor : null;
  if (sp !== lastFloor) { if (sp && lastFloor && sp !== lastFloor) swaps.push(now); lastFloor = sp; floorSince = now; }
  swaps = swaps.filter((t) => now - t < 9000);
  const on = [...people.values()].filter((p) => p.online), off = [...people.values()].filter((p) => !p.online && !p.lobby);
  const talking = on.filter((p) => (p.jaw || 0) > 0.25).length;
  overlap = talking >= 2 ? overlap || now : 0;                                  // duas pessoas ao mesmo tempo, e desde quando
  const any = (list, not) => { const l = list.filter((p) => p !== not); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
  if (!shot) { cut('aberto', null, null, now); shot.speaker = null; }
  const age = now - shot.at;
  const speakerShot = (who) => { cut(Math.random() < 0.5 ? 'close' : 'medio', who, null, now, between(PACE.hold)); shot.speaker = who; shot.since = now; lastSpeaker = who; };
  // Bate-boca (várias trocas seguidas ou gente falando junto): abre o plano e segura.
  if ((swaps.length >= 3 || (overlap && now - overlap > 1200)) && shot.kind !== 'aberto' && age > 2500) { cut('aberto', null, null, now); shot.speaker = sp; swaps = []; }
  // Outra pessoa pegou a palavra de verdade (não foi só um "aham"), e o plano atual já durou o mínimo.
  else if (sp && shot.speaker !== sp && now - floorSince > PACE.take && age > (shot.kind === 'reacao' ? 2000 : PACE.min) && !(shot.kind === 'aberto' && swaps.length >= 2)) {
    const prev = lastSpeaker && lastSpeaker !== sp && people.has(lastSpeaker.id) && lastSpeaker.online ? lastSpeaker : null;
    if (prev && Math.abs(prev.x - sp.x) < DX * 1.2 && prev.y === sp.y && Math.random() < 0.25) { cut('dupla', sp, prev, now, between(PACE.hold)); shot.speaker = sp; lastSpeaker = sp; } else speakerShot(sp);
  } else if (age >= shot.dur) {
    if (sp) {
      const r = Math.random(), longTalk = now - floorSince > 12000;
      if (shot.subj !== sp) speakerShot(sp);                                                          // volta para quem fala
      else if (longTalk && r < 0.5 && (on.length > 1 || off.length)) { cut('reacao', (Math.random() < 0.12 && any(off)) || any(on, sp) || any(off), null, now, between(PACE.react)); shot.speaker = sp; }
      else if (longTalk && r < 0.75) { cut(shot.kind === 'close' ? 'medio' : 'close', sp, null, now, between(PACE.hold)); shot.speaker = sp; }   // muda o tamanho do quadro
      else if (longTalk && on.length > 2) { cut('aberto', null, null, now, 5000); shot.speaker = sp; }
      else shot.dur += 4000;                                                                          // fala ainda curta: segura o plano
    } else if (shot.kind !== 'aberto') { cut('aberto', null, null, now); shot.speaker = null; }       // silêncio: abre
    else { cut('reacao', (Math.random() < 0.2 && any(off)) || any(on) || any(off), null, now, between(PACE.tour)); shot.speaker = null; }   // e passeia devagar pelos rostos
  }
  const k = clamp((now - shot.at) / shot.dur);
  camera.position.lerpVectors(shot.a, shot.b, k); camera.lookAt(shot.look);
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
    tg[U.eyeBlinkLeft] = p.me ? f[4] : f[3]; tg[U.eyeBlinkRight] = p.me ? f[3] : f[4];
    tg[U.browInnerUp] = tg[U.browOuterUpLeft] = tg[U.browOuterUpRight] = f[5];
    tg[U.browDownLeft] = tg[U.browDownRight] = f[6];
    tg[U.mouthSmileLeft] = tg[U.mouthSmileRight] = f[7]; tg[U.cheekSquintLeft] = tg[U.cheekSquintRight] = f[7] * 0.6;
    look(tg, f[8] * s, f[9]);
    tg[U.eyeWideLeft] = tg[U.eyeWideRight] = f[10]; tg[U.mouthPucker] = f[11]; tg[U.jawOpen] = f[12] || 0;
  } else {
    // Câmera desligada: vida própria. Fica quieta a maior parte do tempo; de vez em quando muda o olhar,
    // e a cabeça vai atrás dos olhos com atraso. Quem fala atrai a atenção, cada um no seu tempo.
    const tired = mood === 'cansado' ? clamp((quiet - TIRED_MS) / (SLEEP_MS - TIRED_MS)) : 0;
    const talking = p.jaw > 0.12, other = speaker && speaker !== p ? speaker : null;
    if ((other ? other.id : null) !== p.attn) {         // alguém começou ou parou de falar: reage daqui a pouco
      p.attn = other ? other.id : null;
      p.gazeUntil = Math.min(p.gazeUntil || 0, now + 220 + Math.random() * (other ? 900 : 1800) * (1 + tired * 2));
      if (other && Math.random() < 0.3) p.exp = { kind: 'brow', at: p.gazeUntil, dur: 900, amp: 0.3 };
    }
    if (now > (p.gazeUntil || 0)) {
      const r = Math.random();
      let hold = 1800 + Math.random() * 3800;
      if (other && r < 0.8) { p.gyaw = clamp((other.x - p.x) * 0.95, -0.62, 0.62); p.gpitch = clamp((p.y - other.y) * 0.55, -0.3, 0.3); hold = 2500 + Math.random() * 4500; }
      else if (talking ? r < 0.65 : r < 0.3) { p.gyaw = (Math.random() - 0.5) * 0.08; p.gpitch = (Math.random() - 0.5) * 0.05; }      // para quem assiste
      else { const a = talking ? 0.3 : 0.5; p.gyaw = (Math.random() - 0.5) * 2 * a * (1 - tired * 0.6); p.gpitch = (Math.random() - 0.45) * 0.26; if (other) hold = 700 + Math.random() * 1100; }
      p.gazeUntil = now + hold * (1 + tired * 1.5);
      if (Math.random() < 0.45) p.blink = now;          // piscar ao mudar o olhar
    }
    if (now > p.blinkAt) { p.blink = now; p.blinkAt = now + (Math.random() < 0.15 ? 320 : 2200 + Math.random() * 4800); }
    let lid = now - p.blink < 140 ? 1 : 0;
    yaw = (p.gyaw || 0) * 0.62 + Math.sin(t * 0.11) * 0.02;
    pitch = (p.gpitch || 0) * 0.6 + Math.sin(t * 0.087 + 1) * 0.015;
    roll = Math.sin(t * 0.071 + 4) * 0.02 - yaw * 0.08;
    look(tg, clamp(((p.gyaw || 0) - p.yaw) * 1.9, -0.8, 0.8), clamp((p.pitch - (p.gpitch || 0)) * 1.9, -0.6, 0.6));
    // Uma expressão pequena de vez em quando, diferente a cada vez.
    if (!p.expAt) p.expAt = now + 9000 + Math.random() * 30000;
    if (now > p.expAt && !tired) { p.exp = { kind: ['brow', 'smile', 'press', 'squint', 'smile'][Math.floor(Math.random() * 5)], at: now, dur: 1400 + Math.random() * 1800, amp: 0.2 + Math.random() * 0.2 }; p.expAt = now + 16000 + Math.random() * 34000; }
    if (p.exp) {
      const e = (now - p.exp.at) / p.exp.dur;
      if (e > 1) p.exp = null;
      else if (e > 0) {
        const a = Math.sin(e * Math.PI) ** 0.7 * p.exp.amp;
        if (p.exp.kind === 'brow') tg[U.browInnerUp] = tg[U.browOuterUpLeft] = tg[U.browOuterUpRight] = a * 1.3;
        else if (p.exp.kind === 'smile') { tg[U.mouthSmileLeft] = tg[U.mouthSmileRight] = a; tg[U.cheekSquintLeft] = tg[U.cheekSquintRight] = a * 0.5; }
        else if (p.exp.kind === 'press') tg[U.mouthPucker] = a * 0.7;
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
  // A boca é da voz. Nas sílabas fortes a cabeça acena de leve e as sobrancelhas sobem.
  if (p.jaw > 0) {
    tg[U.jawOpen] = Math.max(tg[U.jawOpen], p.jaw * 0.55);
    tg[U.mouthFunnel] = Math.max(tg[U.mouthFunnel], p.round * 0.6); tg[U.mouthPucker] = Math.max(tg[U.mouthPucker], p.round * 0.25);
    tg[U.mouthStretchLeft] = tg[U.mouthStretchRight] = p.wide * 0.22;
    if (!live) { const hit = clamp((p.jaw - 0.55) * 2.2); pitch += hit * 0.035; tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], hit * 0.3); }
  }
  const k = 1 - Math.pow(0.0000004, dt), kh = 1 - Math.pow(0.002, dt);
  for (let i = 0; i < USED.length; i++) p.cur[i] += (clamp(tg[i]) - p.cur[i]) * (i === U.jawOpen ? Math.min(1, k * 1.4) : k);
  for (const mesh of p.meshes) { const map = mesh.userData.map, inf = mesh.morphTargetInfluences; for (let i = 0; i < map.length; i++) if (map[i] >= 0) inf[map[i]] = p.cur[i]; }
  if (p.force) for (const mesh of p.meshes) for (const k in p.force) { const i = mesh.morphTargetDictionary[k]; if (i !== undefined) mesh.morphTargetInfluences[i] = p.force[k]; }
  p.yaw += (clamp(yaw, -0.9, 0.9) - p.yaw) * kh; p.pitch += (clamp(pitch, -0.45, 0.5) - p.pitch) * kh; p.roll += (clamp(roll, -0.4, 0.4) - p.roll) * kh;
  p.pivot.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); p.pivot.position.y = -0.24 + bob;
  p.pivot.updateMatrixWorld(true);
  p.clip.set(euler0, -(NECK + 0.24)).applyMatrix4(mat4.copy(p.pivot.matrixWorld));

  // Bolhas ao falar.
  if (p.jaw > 0.3 && Math.random() < dt * 5) puff(p, 0.5 + Math.random() * 1.1);
  for (const b of p.bubbles) if (b.userData.life > 0) { b.userData.life -= dt * 0.55; b.position.y += dt * 0.19; b.position.x += Math.sin(now / 130 + b.position.y * 40) * dt * 0.02; if (b.userData.life <= 0 || b.position.y > 0.1) { b.userData.life = 0; b.visible = false; } }

  // Poeira e água velha, pelo tempo fora.
  const days = p.online || p.lobby ? 0 : (Date.now() - p.since) / DAY;
  p.dustMat.opacity = clamp((days - DUST_FROM) / (DUST_FULL - DUST_FROM)) * 0.85;
  const old = clamp((days - YELLOW_FROM) / (YELLOW_FULL - YELLOW_FROM));
  p.waterMat.color.copy(WATER).lerp(STALE, old); p.waterMat.opacity = 0.24 + old * 0.2;

  // Luz na base: verde ligada, forte ao falar, vermelha no mudo, apagada para quem está fora.
  p.ledMat.color.setHex(!p.online ? 0x1d2624 : p.jaw > 0.12 ? 0x9dffd0 : p.track || p.fake ? 0x25c47a : 0xff4a3a);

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
let floor = null, floorAt = 0;
function draw(now) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000 || 0.016); lastDraw = now;
  // Quem está com a palavra: o mais alto, e continua sendo por um instante depois de parar (pausas entre frases).
  let loud = null;
  for (const p of people.values()) if (p.online && (p.jaw || 0) > 0.12 && (!loud || p.jaw > loud.jaw)) loud = p;
  if (loud) { if (!floor || floor === loud || loud.jaw > (floor.jaw || 0) + 0.25) floor = loud; floorAt = now; }
  else if (floor && (now - floorAt > 1400 || !people.has(floor.id))) floor = null;
  for (const p of people.values()) animate(p, now, dt, floor);
  animateProps(now, dt);
  if (directing()) direct(now);
  renderer.render(scene, camera);
}
function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - lastDraw < 30) return;                      // no máximo uns 30 quadros por segundo
  try { draw(now); } catch (err) { if (!loop.warned) { loop.warned = true; log('quadro falhou: ' + err.message); } }
}

// ---------- montar e desmontar ----------
function mount(box, uiBox) {
  if (host === box && renderer) return;
  unmount();
  host = box; host.hidden = false;
  canvas = document.createElement('canvas');
  labels = el('div', 'cena-labels');
  host.append(canvas); (uiBox || host).append(labels);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
  // Luz: um ambiente de estúdio para os reflexos (vidro, metal), céu esverdeado, sol quente com sombra e contraluz frio.
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3; pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xdfffee, 0x12332a, 1.0));
  sun = new THREE.DirectionalLight(0xfff1dc, 1.9); sun.position.set(2.2, 3.4, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01; sun.shadow.radius = 5; scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8fffe6, 1.2); rim.position.set(-1.6, 1.0, -1.2); scene.add(rim);
  loader = loader || new GLTFLoader();
  resizer = new ResizeObserver(() => arrange()); resizer.observe(host);
  lastDraw = performance.now();
  raf = requestAnimationFrame(loop);
}
function unmount() {
  cancelAnimationFrame(raf); raf = 0;
  unwatch();
  if (resizer) { resizer.disconnect(); resizer = null; }
  for (const p of [...people.values()]) drop(p);
  for (const k in props) { props[k].label.remove(); delete props[k]; }
  order = []; shelves = [];
  if (renderer) { renderer.dispose(); renderer = null; }
  if (labels) labels.remove();
  if (host) { host.replaceChildren(); host.hidden = true; }
  scene = camera = canvas = labels = host = null; sun = null; shared = null; plankMats.clear();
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
    clamp((s.eyeWideLeft + s.eyeWideRight) / 2 * 1.6), clamp((s.mouthPucker - 0.25) * 1.4), clamp((s.jawOpen - 0.06) * 1.2)].map(q);
  mineAt = now;
  if (api.onPose && now - lastSent > 80) { lastSent = now; api.onPose(mine); }
}

const slot = el('div', 'cena-slot');
const clockSlot = el('span', 'cena-relogio');
const api = { slot, clockSlot, setProps, setShow, onShot: null, onAct: null, onLayout: null, get tvRect() { return tvRect; }, pause: () => { cancelAnimationFrame(raf); raf = 0; }, step: (now) => draw(now), get pose() { return mine; }, shot: (now) => { draw(now === undefined ? performance.now() : now); return canvas.toDataURL('image/jpeg', 0.88); }, CAST, mount, unmount, sync, merge, forget, onForget: null, shelf: shelfList, watch, unwatch, onPose: null, get mounted() { return !!renderer; }, get people() { return people; } };
T.cena = api;
window.dispatchEvent(new Event('brains-cena'));
