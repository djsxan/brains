// Brains: protótipo do Face Link.
// A câmera fica só neste aparelho: o MediaPipe mede 52 expressões e a pose da cabeça,
// e esses números movem as expressões de mesmo nome (padrão ARKit) no personagem.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { FaceLandmarker, FilesetResolver } from './vendor/mp/vision_bundle.mjs';

const $ = (id) => document.getElementById(id);
const statusEl = $('status'), goBtn = $('go'), video = $('video');
const say = (t) => { statusEl.textContent = t; };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- cena ----------
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
scene.add(new THREE.HemisphereLight(0xdfffee, 0x12332a, 1.5));
const key = new THREE.DirectionalLight(0xfff4e2, 2.4); key.position.set(1.2, 1.6, 2.2); scene.add(key);
const rim = new THREE.DirectionalLight(0x8fffe6, 1.6); rim.position.set(-1.4, 1.2, -1.6); scene.add(rim);

const pivot = new THREE.Group(); scene.add(pivot);
const morphMeshes = [];      // malhas com expressões
const target = {};           // valor desejado por expressão
const current = {};          // valor suavizado
let headTarget = new THREE.Euler(), headNow = new THREE.Euler();

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

const CAST = { capita: 'A Capitã', forasteiro: 'O Forasteiro', cientista: 'A Cientista', viajante: 'A Viajante', diplomata: 'A Diplomata' };
const loader = new GLTFLoader();
let loadToken = 0;

function setMaterials(model) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (o.morphTargetDictionary) morphMeshes.push(o);
    const m = o.material;
    if (!m) return;
    // O arquivo marca tudo como translúcido; só pelos, cílios e córnea precisam disso.
    const n = (m.name || o.name || '');
    if (/high-poly|eye(?!b|l)/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.01; o.renderOrder = 1; }
    else if (/brow|lash/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.02; o.renderOrder = 2; }
    else if (/hair|ponytail|bob|afro|braid|long|short/i.test(n)) { m.transparent = false; m.alphaTest = 0.35; m.depthWrite = true; m.side = THREE.DoubleSide; }
    else { m.transparent = false; m.depthWrite = true; m.alphaTest = 0; m.side = THREE.FrontSide; }
    m.needsUpdate = true;
  });
}

function loadAvatar(id) {
  const token = ++loadToken;
  say('Carregando ' + CAST[id] + '…');
  document.querySelectorAll('#cast button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  $('who').textContent = CAST[id];
  loader.load('avatars/' + id + '.glb', (gltf) => {
    if (token !== loadToken) return;                 // outro personagem foi escolhido no meio do caminho
    for (const old of [...pivot.children]) {
      pivot.remove(old);
      old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    }
    morphMeshes.length = 0;
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const top = box.max.y, neck = top - 0.26;
    model.position.y = -neck;              // gira em torno do pescoço
    pivot.position.y = neck;
    pivot.add(model);
    setMaterials(model);
    camera.position.set(0, top - 0.10, 1.0);
    camera.lookAt(0, top - 0.135, 0);
    resize();
    goBtn.disabled = false;
    say(tracking ? 'Face Link ligado. Mexa o rosto e fale.' : 'Personagem pronto. Ligue a câmera para ele copiar o seu rosto.');
    if (!tracking && location.hostname === 'localhost' && location.hash.endsWith('-auto')) startTracking();   // só para teste local
  }, undefined, () => { if (token === loadToken) say('Não consegui carregar o personagem.'); });
}

const castEl = $('cast');
for (const id of Object.keys(CAST)) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.id = id; b.title = CAST[id]; b.setAttribute('aria-label', CAST[id]); b.setAttribute('aria-pressed', 'false');
  const img = document.createElement('img'); img.src = 'avatars/thumbs/' + id + '.jpg'; img.alt = '';
  b.append(img); b.addEventListener('click', () => loadAvatar(id)); castEl.append(b);
}
const wanted = location.hash.slice(1).replace(/-auto$/, '');
loadAvatar(CAST[wanted] ? wanted : 'capita');

// ---------- rastreio ----------
let landmarker = null, tracking = false, lastVideoTime = -1, lastSeen = 0;
const GAIN = { jawOpen: 1.3, mouthSmileLeft: 1.35, mouthSmileRight: 1.35, eyeBlinkLeft: 1.25, eyeBlinkRight: 1.25, browInnerUp: 1.3, browOuterUpLeft: 1.3, browOuterUpRight: 1.3, mouthPucker: 1.2, mouthFunnel: 1.2 };
// Efeito espelho: a direita de quem está na câmera vira o lado esquerdo do personagem.
const mirrorName = (n) => n.endsWith('Left') ? n.slice(0, -4) + 'Right' : n.endsWith('Right') ? n.slice(0, -5) + 'Left' : n;

async function startTracking() {
  goBtn.disabled = true;
  say('Pedindo acesso à câmera…');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
  } catch (e) {
    say(e && e.name === 'NotFoundError' ? 'Nenhuma câmera encontrada neste aparelho.' : 'A câmera não está disponível aqui. O personagem segue no modo demonstração.');
    goBtn.disabled = false;
    return;
  }
  video.srcObject = stream;
  await video.play();
  $('cam').style.display = 'block';
  say('Carregando o rastreio facial…');
  try {
    const files = await FilesetResolver.forVisionTasks('./vendor/mp/wasm');
    const opts = (delegate) => ({ baseOptions: { modelAssetPath: './models/face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
    try { landmarker = await FaceLandmarker.createFromOptions(files, opts('GPU')); }
    catch (e) { landmarker = await FaceLandmarker.createFromOptions(files, opts('CPU')); }
  } catch (e) {
    say('O rastreio facial não carregou neste navegador.');
    stream.getTracks().forEach((t) => t.stop());
    $('cam').style.display = 'none';
    goBtn.disabled = false;
    return;
  }
  tracking = true;
  goBtn.textContent = 'Desligar a câmera';
  goBtn.disabled = false;
  say('Face Link ligado. Mexa o rosto e fale.');
}

function stopTracking() {
  tracking = false;
  const s = video.srcObject; if (s) s.getTracks().forEach((t) => t.stop());
  video.srcObject = null; $('cam').style.display = 'none';
  goBtn.textContent = 'Ligar a câmera';
  say('Câmera desligada. Personagem em modo demonstração.');
}
goBtn.addEventListener('click', () => (tracking ? stopTracking() : startTracking()));
$('mirror').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = on ? 'Sua câmera: mostrando' : 'Sua câmera: escondida';
  $('cam').style.visibility = on ? 'visible' : 'hidden';
});

const mtx = new THREE.Matrix4();
function readFace(now) {
  if (!tracking || !landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const r = landmarker.detectForVideo(video, now);
  const shapes = r.faceBlendshapes && r.faceBlendshapes[0];
  if (!shapes) { if (now - lastSeen > 1200) say('Não estou vendo o seu rosto. Chegue mais perto da câmera.'); return; }
  if (now - lastSeen > 1200) say('Face Link ligado. Mexa o rosto e fale.');
  lastSeen = now;
  for (const c of shapes.categories) {
    if (c.categoryName === '_neutral') continue;
    target[mirrorName(c.categoryName)] = Math.min(1, c.score * (GAIN[c.categoryName] || 1));
  }
  const m = r.facialTransformationMatrixes && r.facialTransformationMatrixes[0];
  if (m) {
    mtx.fromArray(m.data);
    const e = new THREE.Euler().setFromRotationMatrix(mtx, 'YXZ');
    headTarget.set(e.x * 0.7, -e.y * 0.7, -e.z * 0.7, 'YXZ');
  }
}

// Sem câmera, o personagem pisca e respira para a tela não ficar parada.
function demo(t) {
  for (const k in target) target[k] = 0;
  if (reduceMotion.matches) { headTarget.set(0, 0, 0); return; }
  const blink = (t % 4.2) < 0.14 ? 1 : 0;
  target.eyeBlinkLeft = target.eyeBlinkRight = blink;
  const s = 0.25 + 0.2 * Math.sin(t * 0.6);
  target.mouthSmileLeft = target.mouthSmileRight = s;
  target.browInnerUp = 0.15 + 0.15 * Math.sin(t * 0.4 + 1);
  headTarget.set(0.03 * Math.sin(t * 0.7), 0.12 * Math.sin(t * 0.45), 0.02 * Math.sin(t * 0.5), 'YXZ');
}

const bar = (id, v) => { $(id).style.width = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%'; };
function frame(ms) {
  const t = ms / 1000;
  if (tracking && ms - lastSeen < 1500) readFace(ms); else { readFace(ms); if (!tracking || ms - lastSeen > 1500) demo(t); }
  for (const k in target) current[k] = (current[k] || 0) + (target[k] - (current[k] || 0)) * 0.45;
  for (const mesh of morphMeshes) {
    const d = mesh.morphTargetDictionary, inf = mesh.morphTargetInfluences;
    for (const k in current) { const i = d[k]; if (i !== undefined) inf[i] = current[k]; }
  }
  headNow.set(headNow.x + (headTarget.x - headNow.x) * 0.3, headNow.y + (headTarget.y - headNow.y) * 0.3, headNow.z + (headTarget.z - headNow.z) * 0.3, 'YXZ');
  pivot.rotation.copy(headNow);
  bar('m-jaw', current.jawOpen || 0);
  bar('m-smile', ((current.mouthSmileLeft || 0) + (current.mouthSmileRight || 0)) / 2);
  bar('m-eyes', 1 - ((current.eyeBlinkLeft || 0) + (current.eyeBlinkRight || 0)) / 2);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
