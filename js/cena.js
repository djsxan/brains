// A chamada como cena: uma prateleira de potes, uma cabeça por pessoa.
// Cada aparelho desenha a cena inteira. Pela rede só passam a voz (como antes) e, de quem está com a câmera
// ligada, uma dúzia de números por instante (giro da cabeça, olhos, sobrancelhas). Nenhum vídeo de rosto é enviado.
// A boca segue a voz de cada um, medida aqui mesmo no som que chega.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';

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
  for (const p of list) if (p.name) shelf[p.name.toLowerCase()] = { n: p.name, h: p.head, t: now };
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
    if (!old || s.t > old.t) { shelf[key] = { n: s.n.trim().slice(0, 32), h: CAST[s.h] ? s.h : 'capita', t: s.t }; changed = true; }
  }
  if (changed) { try { localStorage.setItem(SHELF_KEY, JSON.stringify(shelf)); } catch (_) { /* sem armazenamento */ } }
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
function parts() {
  if (shared) return shared;
  shared = {
    base: new THREE.CylinderGeometry(0.195, 0.21, 0.075, 40),
    rim: new THREE.CylinderGeometry(0.183, 0.183, 0.018, 40),
    collar: new THREE.CylinderGeometry(0.07, 0.085, 0.05, 28),
    water: new THREE.CylinderGeometry(0.166, 0.166, 0.42, 40, 1, false),
    glass: new THREE.CylinderGeometry(0.176, 0.176, 0.45, 40, 1, true),
    cap: new THREE.SphereGeometry(0.176, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    shine: new THREE.CylinderGeometry(0.1775, 0.1775, 0.36, 12, 1, true, -0.95, 0.22),
    shine2: new THREE.CylinderGeometry(0.1775, 0.1775, 0.3, 6, 1, true, -0.66, 0.06),
    bubble: new THREE.SphereGeometry(0.007, 8, 6),
    metal: new THREE.MeshStandardMaterial({ color: 0x2a3b38, metalness: 0.75, roughness: 0.38 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9fb7b0, metalness: 0.9, roughness: 0.3 }),
    glassMat: new THREE.MeshBasicMaterial({ color: 0xe9fffb, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }),
    shineMat: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.26, depthWrite: false }),
    bubbleMat: new THREE.MeshBasicMaterial({ color: 0xeafffb, transparent: true, opacity: 0.6, depthWrite: false }),
    wood: new THREE.MeshStandardMaterial({ color: 0x1b2f2b, metalness: 0.2, roughness: 0.7 }),
    dust: dustTexture(),
  };
  return shared;
}
function buildJar(p) {
  const s = parts(), g = new THREE.Group();
  const add = (geo, mat, y, order) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (order) m.renderOrder = order; g.add(m); return m; };
  add(s.base, s.metal, -0.345); add(s.rim, s.steel, -0.3); add(s.collar, s.steel, -0.285);
  p.waterMat = new THREE.MeshBasicMaterial({ color: WATER.clone(), transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  add(s.water, p.waterMat, -0.09, 5);
  add(s.glass, s.glassMat, -0.075, 6);
  const cap = add(s.cap, s.glassMat, 0.15, 6); cap.scale.y = 0.3;
  add(s.shine, s.shineMat, -0.07, 7); add(s.shine2, s.shineMat, -0.05, 7);
  p.dustMat = new THREE.MeshBasicMaterial({ map: s.dust, transparent: true, opacity: 0, depthWrite: false });
  add(s.glass, p.dustMat, -0.075, 8).scale.set(1.004, 1, 1.004);
  const dcap = add(s.cap, p.dustMat, 0.15, 8); dcap.scale.set(1.004, 0.3, 1.004);
  p.bubbles = [];
  for (let i = 0; i < 7; i++) { const b = add(s.bubble, s.bubbleMat, -1, 4); b.visible = false; b.userData = { life: 0 }; p.bubbles.push(b); }
  p.pivot = new THREE.Group(); p.pivot.position.y = -0.24; g.add(p.pivot);
  p.clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  p.jar = g; scene.add(g);
}

// ---------- cabeças ----------
function loadModel(id) {
  if (!CAST[id]) id = 'capita';
  if (!models.has(id)) {
    models.set(id, new Promise((resolve, reject) => {
      loader.load('avatars/' + id + '.glb', (gltf) => resolve(gltf.scene), undefined, () => { models.delete(id); reject(new Error('não carregou ' + id)); });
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
  const model = src.clone(true), top = new THREE.Box3().setFromObject(src).max.y;
  model.position.y = 0.24 - top;                       // topo da cabeça na altura 0 do pote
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
function hear(p) {
  p.jaw = p.round = p.wide = 0;
  if (!p.analyser) return;
  p.analyser.getByteFrequencyData(p.bins);
  const hz = audioCtx.sampleRate / 512, band = (a, b) => { let s = 0, i0 = Math.round(a / hz), i1 = Math.round(b / hz); for (let i = i0; i < i1; i++) s += p.bins[i]; return s / (i1 - i0) / 255; };
  const low = band(180, 700), mid = band(700, 2500), high = band(2500, 6000);
  const loud = clamp((low * 0.9 + mid * 1.2 + high * 0.6 - 0.22) * 1.9);
  if (loud < 0.06) return;
  const sum = low + mid + high + 1e-3;
  p.jaw = clamp(loud * 1.15); p.round = clamp((low / sum - 0.36) * 3) * loud; p.wide = clamp((high / sum - 0.2) * 3.5) * loud;
}

// ---------- quem está na prateleira ----------
function sync(list) {
  if (!scene) return;
  const shelf = remember(list), seen = new Set();
  const all = list.map((x) => Object.assign({ online: true }, x));
  const names = new Set(list.map((x) => (x.name || '').toLowerCase()));
  Object.values(shelf).filter((s) => s && s.n && !names.has(s.n.toLowerCase())).sort((a, b) => b.t - a.t).slice(0, 40)
    .forEach((s) => all.push({ id: 'fora:' + s.n.toLowerCase(), name: s.n, head: s.h, online: false, since: s.t }));
  const now = performance.now();
  for (const x of all) {
    seen.add(x.id);
    let p = people.get(x.id);
    if (!p) {
      p = { id: x.id, cur: new Float32Array(USED.length), yaw: 0, pitch: 0, roll: 0, spoke: now, born: now, seed: Math.random() * 100, blinkAt: now + 1500, blink: 0, yawnAt: 0, wake: 0, meshes: [] };
      buildJar(p);
      p.label = el('div', 'cena-label'); p.plate = el('span', 'cena-plate'); p.time = el('small', 'cena-time'); p.label.append(p.plate, p.time); labels.append(p.label);
      people.set(x.id, p);
      // Quem entra acorda: arregala os olhos por um instante.
      if (x.online) p.wake = now;
    }
    Object.assign(p, { name: x.name || '?', head: x.head, online: x.online, me: !!x.me, peer: x.peer || null, track: x.track || null, since: x.since || 0 });
    p.plate.textContent = p.name; p.label.classList.toggle('fora', !p.online); p.label.classList.toggle('eu', p.me);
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
  scene.remove(p.jar); p.waterMat.dispose(); p.dustMat.dispose(); p.label.remove();
  people.delete(p.id);
}

// ---------- arrumação ----------
function arrange() {
  if (!renderer || !host) return;
  const w = host.clientWidth || 1, h = host.clientHeight || 1, n = Math.max(1, order.length);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  const aspect = w / h;
  let cols = 1, best = 1e9;
  for (let c = 1; c <= Math.min(n, 8); c++) {           // a grade que deixa os potes maiores
    const r = Math.ceil(n / c), need = Math.max((r * DY + 0.1) / 2, (c * DX + 0.1) / 2 / aspect);
    if (need < best - 1e-6) { best = need; cols = c; }
  }
  const rows = Math.ceil(n / cols), fov = 24;
  camera.fov = fov; camera.aspect = aspect;
  const dist = Math.max(best, 0.42) / Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 1.04;
  camera.position.set(0, 0.03, dist); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  for (const s of shelves) scene.remove(s);
  shelves = [];
  const v = new THREE.Vector3();
  order.forEach((id, i) => {
    const p = people.get(id); if (!p) return;
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, c = i - r * cols;
    p.x = (c - (inRow - 1) / 2) * DX; p.y = ((rows - 1) / 2 - r) * DY + 0.115;
    p.jar.position.set(p.x, p.y, 0);
    v.set(p.x, p.y - 0.4, 0.2).project(camera);
    p.label.style.left = ((v.x + 1) / 2 * w) + 'px'; p.label.style.top = ((1 - v.y) / 2 * h) + 'px';
    p.label.style.fontSize = clamp(h / (rows * 30), 10, 15) + 'px';
  });
  for (let r = 0; r < rows; r++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(cols * DX + 0.3, 0.035, 0.52), parts().wood);
    plank.position.set(0, ((rows - 1) / 2 - r) * DY + 0.115 - 0.4, 0); scene.add(plank); shelves.push(plank);
  }
}

// ---------- animação ----------
const euler = new THREE.Euler(), mat4 = new THREE.Matrix4();
function span(ms) {
  const m = Math.floor(ms / 60e3);
  if (m < 60) return m + ' min';
  if (m < 48 * 60) return Math.floor(m / 60) + ' h';
  return Math.floor(m / 1440) + ' d';
}
function animate(p, now, dt, speakerX) {
  const t = now / 1000 + p.seed, tg = p.tg || (p.tg = new Float32Array(USED.length));
  tg.fill(0);
  let yaw = 0, pitch = 0, roll = 0, bob = Math.sin(t * 0.9) * 0.006;
  if (p.online) hear(p); else p.jaw = p.round = p.wide = 0;
  if (p.jaw > 0.12) p.spoke = now;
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
    pitch = 0.3 + breath * 0.025; roll = 0.13 * (p.seed % 2 < 1 ? 1 : -1); yaw = 0.08 * Math.sin(p.seed);
    tg[U.jawOpen] = 0.1 + Math.max(0, breath) * 0.08; bob = breath * 0.004;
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
    // Câmera desligada: vida própria. Pisca, olha em volta e vira para quem fala.
    if (now > p.blinkAt) { p.blink = now; p.blinkAt = now + 1800 + Math.random() * 4200; }
    const tired = mood === 'cansado' ? clamp((quiet - TIRED_MS) / (SLEEP_MS - TIRED_MS)) : 0;
    let lid = now - p.blink < 130 ? 1 : 0;
    lid = Math.max(lid, tired ? 0.35 + tired * 0.4 + Math.max(0, Math.sin(t * 0.5)) * 0.15 : 0);
    tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = lid;
    const toward = speakerX === null || p.jaw > 0.12 ? 0 : clamp((speakerX - p.x) * 0.9, -0.55, 0.55);
    yaw = toward + Math.sin(t * 0.31) * 0.14 * (1 - tired) + Math.sin(t * 0.13 + 2) * 0.08;
    pitch = Math.sin(t * 0.23 + 1) * 0.05 + tired * 0.16; roll = Math.sin(t * 0.19 + 4) * 0.04 + tired * 0.06;
    look(tg, clamp(toward * 0.8 + Math.sin(t * 0.47) * 0.25, -0.7, 0.7), Math.sin(t * 0.37) * 0.15 - tired * 0.3);
    tg[U.mouthSmileLeft] = tg[U.mouthSmileRight] = 0.12 * (1 - tired);
    if (tired) {                                        // bocejo de vez em quando
      if (!p.yawnAt) p.yawnAt = now + 15000 + Math.random() * 25000;
      const y = (now - p.yawnAt) / 2600;
      if (y > 1) p.yawnAt = 0;
      else if (y > 0) { const k = Math.sin(y * Math.PI); tg[U.jawOpen] = k * 0.85; tg[U.mouthFunnel] = k * 0.4; tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = Math.max(lid, k); pitch -= k * 0.12; }
    } else p.yawnAt = 0;
  }
  // Acabou de entrar: arregala os olhos e sacode a cabeça por um instante.
  if (p.wake && now - p.wake < 1600) { const k = 1 - (now - p.wake) / 1600; tg[U.eyeWideLeft] = tg[U.eyeWideRight] = k; tg[U.browInnerUp] = Math.max(tg[U.browInnerUp], k); roll += Math.sin((now - p.wake) / 60) * 0.12 * k; }
  // A boca é da voz.
  if (p.jaw > 0) {
    tg[U.jawOpen] = Math.max(tg[U.jawOpen], p.jaw * 0.75);
    tg[U.mouthFunnel] = Math.max(tg[U.mouthFunnel], p.round * 0.8); tg[U.mouthPucker] = Math.max(tg[U.mouthPucker], p.round * 0.35);
    tg[U.mouthStretchLeft] = tg[U.mouthStretchRight] = p.wide * 0.6;
    bob += p.jaw * 0.004 * Math.sin(now / 45);
  }
  const k = 1 - Math.pow(0.0000004, dt), kh = 1 - Math.pow(0.002, dt);
  for (let i = 0; i < USED.length; i++) p.cur[i] += (clamp(tg[i]) - p.cur[i]) * (i === U.jawOpen ? Math.min(1, k * 1.4) : k);
  for (const mesh of p.meshes) { const map = mesh.userData.map, inf = mesh.morphTargetInfluences; for (let i = 0; i < map.length; i++) if (map[i] >= 0) inf[map[i]] = p.cur[i]; }
  p.yaw += (clamp(yaw, -0.9, 0.9) - p.yaw) * kh; p.pitch += (clamp(pitch, -0.45, 0.5) - p.pitch) * kh; p.roll += (clamp(roll, -0.4, 0.4) - p.roll) * kh;
  p.pivot.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); p.pivot.position.y = -0.24 + bob;
  p.pivot.updateMatrixWorld(true);
  p.clip.set(euler0, -(NECK + 0.24)).applyMatrix4(mat4.copy(p.pivot.matrixWorld));

  // Bolhas ao falar.
  if (p.jaw > 0.3 && Math.random() < dt * 9) { const b = p.bubbles.find((x) => x.userData.life <= 0); if (b) { b.userData.life = 1; b.position.set((Math.random() - 0.5) * 0.09, -0.19, 0.09 + Math.random() * 0.04); b.scale.setScalar(0.6 + Math.random() * 1.3); b.visible = true; } }
  for (const b of p.bubbles) if (b.userData.life > 0) { b.userData.life -= dt * 0.55; b.position.y += dt * 0.19; b.position.x += Math.sin(now / 130 + b.position.y * 40) * dt * 0.02; if (b.userData.life <= 0 || b.position.y > 0.1) { b.userData.life = 0; b.visible = false; } }

  // Poeira e água velha, pelo tempo fora.
  const days = p.online ? 0 : (Date.now() - p.since) / DAY;
  p.dustMat.opacity = clamp((days - DUST_FROM) / (DUST_FULL - DUST_FROM)) * 0.85;
  const old = clamp((days - YELLOW_FROM) / (YELLOW_FULL - YELLOW_FROM));
  p.waterMat.color.copy(WATER).lerp(STALE, old); p.waterMat.opacity = 0.2 + old * 0.22;

  // Tempo discreto embaixo do nome.
  let text = '';
  if (!p.online) text = 'fora há ' + (Date.now() - p.since < 60e3 ? 'instantes' : span(Date.now() - p.since));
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
function draw(now) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000 || 0.016); lastDraw = now;
  let speakerX = null, loudest = 0.12;
  for (const p of people.values()) if (p.online && (p.jaw || 0) > loudest) { loudest = p.jaw; speakerX = p.x; }
  for (const p of people.values()) animate(p, now, dt, speakerX);
  renderer.render(scene, camera);
}
function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - lastDraw < 30) return;                      // no máximo uns 30 quadros por segundo
  try { draw(now); } catch (err) { if (!loop.warned) { loop.warned = true; log('quadro falhou: ' + err.message); } }
}

// ---------- montar e desmontar ----------
function mount(box) {
  if (host === box && renderer) return;
  unmount();
  host = box; host.hidden = false;
  canvas = document.createElement('canvas');
  labels = el('div', 'cena-labels');
  host.append(canvas, labels);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
  scene.add(new THREE.HemisphereLight(0xdfffee, 0x12332a, 1.5));
  const key = new THREE.DirectionalLight(0xfff4e2, 2.3); key.position.set(1.2, 1.6, 2.4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fffe6, 1.3); rim.position.set(-1.6, 1.0, -1.2); scene.add(rim);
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
  order = []; shelves = [];
  if (renderer) { renderer.dispose(); renderer = null; }
  if (host) { host.replaceChildren(); host.hidden = true; }
  scene = camera = canvas = labels = host = null;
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

const api = { get pose() { return mine; }, shot: () => { draw(performance.now()); return canvas.toDataURL('image/jpeg', 0.88); }, CAST, mount, unmount, sync, merge, shelf: shelfList, watch, unwatch, onPose: null, get mounted() { return !!renderer; }, get people() { return people; } };
T.cena = api;
window.dispatchEvent(new Event('brains-cena'));
