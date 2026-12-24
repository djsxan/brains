// Personagem no lugar da câmera.
// A câmera de verdade fica só neste aparelho: o MediaPipe mede 52 expressões e a pose da cabeça,
// esses números movem um personagem 3D, e o desenho dele vira a "câmera" enviada aos amigos.
// Para o resto do app é um vídeo comum: mosaico, qualidade, programas de Windows e Android seguem iguais.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { FaceLandmarker, FilesetResolver } from '../vendor/mp/vision_bundle.mjs';

const T = (window.Telepatia = window.Telepatia || {});
const log = (text) => { if (T.log) T.log('avatar', text); };

const NAMES = 'browDownLeft,browDownRight,browInnerUp,browOuterUpLeft,browOuterUpRight,cheekPuff,cheekSquintLeft,cheekSquintRight,eyeBlinkLeft,eyeBlinkRight,eyeLookDownLeft,eyeLookDownRight,eyeLookInLeft,eyeLookInRight,eyeLookOutLeft,eyeLookOutRight,eyeLookUpLeft,eyeLookUpRight,eyeSquintLeft,eyeSquintRight,eyeWideLeft,eyeWideRight,jawForward,jawLeft,jawOpen,jawRight,mouthClose,mouthDimpleLeft,mouthDimpleRight,mouthFrownLeft,mouthFrownRight,mouthFunnel,mouthLeft,mouthLowerDownLeft,mouthLowerDownRight,mouthPressLeft,mouthPressRight,mouthPucker,mouthRight,mouthRollLower,mouthRollUpper,mouthShrugLower,mouthShrugUpper,mouthSmileLeft,mouthSmileRight,mouthStretchLeft,mouthStretchRight,mouthUpperUpLeft,mouthUpperUpRight,noseSneerLeft,noseSneerRight,tongueOut'.split(',');
const IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const GAIN = { jawOpen: 1.3, mouthSmileLeft: 1.35, mouthSmileRight: 1.35, eyeBlinkLeft: 1.25, eyeBlinkRight: 1.25, browInnerUp: 1.3, browOuterUpLeft: 1.3, browOuterUpRight: 1.3, mouthPucker: 1.2, mouthFunnel: 1.2 };
const CAST = { capita: 'A Capitã', forasteiro: 'O Forasteiro', cientista: 'A Cientista', viajante: 'A Viajante', diplomata: 'A Diplomata' };
const SIZE = { 360: [640, 360], 480: [854, 480] };
const FPS = 30;

let renderer, scene, camera, pivot, canvas, landmarker, loader;
let meshes = [], loadToken = 0, current = '';
let video = null, outTrack = null, ticker = null, lastVideoTime = -1, lastSeen = -1e9;
const target = new Float32Array(NAMES.length), now = new Float32Array(NAMES.length);
let head = [0, 0, 0], headNow = [0, 0, 0];
const mtx = new THREE.Matrix4(), euler = new THREE.Euler();

// Só a cabeça e o pescoço giram; ombros e tronco ficam parados.
// Os personagens não têm ossos, então a rotação é aplicada no desenho de cada ponto: nada abaixo da base
// do pescoço, tudo acima do queixo, e uma passagem suave entre os dois. As alturas são em metros, com o
// topo da cabeça em y = 0.
const headU = {
  uHeadRot: { value: new THREE.Matrix3() },
  uHeadPivot: { value: new THREE.Vector3(0, -0.245, -0.01) },
  uNeck: { value: new THREE.Vector2(-0.315, -0.2) },
};
const headMtx = new THREE.Matrix4(), headEuler = new THREE.Euler();
function bendNeck(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, headU);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat3 uHeadRot;\nuniform vec3 uHeadPivot;\nuniform vec2 uNeck;')
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        float headN = smoothstep(uNeck.x, uNeck.y, (modelMatrix * vec4(position, 1.0)).y);
        mat3 headView = mat3(viewMatrix);
        transformedNormal = normalize(mix(transformedNormal, headView * uHeadRot * transpose(headView) * transformedNormal, headN));`)
      .replace('#include <project_vertex>', `vec4 headW = modelMatrix * vec4(transformed, 1.0);
        float headK = smoothstep(uNeck.x, uNeck.y, headW.y);
        headW.xyz = mix(headW.xyz, uHeadRot * (headW.xyz - uHeadPivot) + uHeadPivot, headK);
        vec4 mvPosition = viewMatrix * headW;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => 'brains-pescoco';
}

function setup(width, height) {
  if (!renderer) {
    canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x143d31);
    camera = new THREE.PerspectiveCamera(24, width / height, 0.05, 20);
    scene.add(new THREE.HemisphereLight(0xdfffee, 0x12332a, 1.5));
    const key = new THREE.DirectionalLight(0xfff4e2, 2.4); key.position.set(1.2, 1.6, 2.2); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fffe6, 1.6); rim.position.set(-1.4, 1.2, -1.6); scene.add(rim);
    pivot = new THREE.Group(); pivot.position.y = -0.26; scene.add(pivot);
    loader = new GLTFLoader();
    // Cena de fundo: o rio na floresta.
    new THREE.TextureLoader().load('bg/rio.jpg', (tex) => { tex.colorSpace = THREE.SRGBColorSpace; scene.background = tex; fitBackground(); });
  }
  renderer.setSize(width, height, false);
  camera.aspect = width / height; camera.updateProjectionMatrix();
  camera.position.set(0, -0.11, 1.0); camera.lookAt(0, -0.15, 0);
  fitBackground();
}

// Recorta a imagem de fundo para cobrir o quadro sem esticar.
function fitBackground() {
  const tex = scene && scene.background;
  if (!tex || !tex.isTexture || !tex.image) return;
  const view = canvas.width / canvas.height, img = tex.image.width / tex.image.height;
  tex.repeat.set(Math.min(1, view / img), Math.min(1, img / view));
  tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2);
}

function tune(model) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (o.morphTargetDictionary) { o.userData.map = NAMES.map((n) => o.morphTargetDictionary[n] ?? -1); meshes.push(o); }
    const m = o.material; if (!m) return;
    // O arquivo marca tudo como translúcido; só pelos, cílios e córnea precisam disso.
    const n = m.name || o.name || '';
    if (/high-poly|eye(?!b|l)/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.01; o.renderOrder = 1; }
    else if (/brow|lash/i.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.02; o.renderOrder = 2; }
    else if (/hair|ponytail|bob|afro|braid|long|short/i.test(n)) { m.transparent = false; m.alphaTest = 0.35; m.depthWrite = true; m.side = THREE.DoubleSide; }
    else { m.transparent = false; m.depthWrite = true; m.alphaTest = 0; m.side = THREE.FrontSide; }
    bendNeck(m);
    m.needsUpdate = true;
  });
}

function loadCharacter(id) {
  if (!CAST[id]) id = 'capita';
  if (id === current && pivot.children.length) return Promise.resolve();
  current = id; const token = ++loadToken;
  return new Promise((resolve, reject) => {
    loader.load('avatars/' + id + '.glb', (gltf) => {
      if (token !== loadToken) return resolve();
      for (const old of [...pivot.children]) {
        pivot.remove(old);
        old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      }
      meshes = [];
      const model = gltf.scene, top = new THREE.Box3().setFromObject(model).max.y;
      model.position.y = 0.26 - top;                      // topo da cabeça em y = 0
      pivot.add(model); tune(model);
      resolve();
    }, undefined, () => reject(new Error('não carregou o personagem ' + id)));
  });
}

async function loadTracker() {
  if (landmarker) return;
  const files = await FilesetResolver.forVisionTasks('vendor/mp/wasm');
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: 'models/face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  try { landmarker = await FaceLandmarker.createFromOptions(files, opts('GPU')); }
  catch (_) { landmarker = await FaceLandmarker.createFromOptions(files, opts('CPU')); }
}

function readFace(ms) {
  if (!landmarker || !video || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  let r;
  try { r = landmarker.detectForVideo(video, ms); } catch (_) { return; }
  const shapes = r.faceBlendshapes && r.faceBlendshapes[0];
  if (!shapes) return;
  lastSeen = ms;
  // Sem espelho: é a visão de quem está do outro lado, como numa câmera. O app espelha a sua própria prévia.
  for (const c of shapes.categories) { const i = IDX[c.categoryName]; if (i !== undefined) target[i] = Math.min(1, c.score * (GAIN[c.categoryName] || 1)); }
  const m = r.facialTransformationMatrixes && r.facialTransformationMatrixes[0];
  if (m) { mtx.fromArray(m.data); euler.setFromRotationMatrix(mtx, 'YXZ'); head = [euler.x * 0.7, euler.y * 0.7, euler.z * 0.7]; }
}

// Rosto fora da câmera: o personagem pisca e respira em vez de congelar.
function idle(t) {
  target.fill(0);
  target[IDX.eyeBlinkLeft] = target[IDX.eyeBlinkRight] = (t % 4.2) < 0.14 ? 1 : 0;
  target[IDX.mouthSmileLeft] = target[IDX.mouthSmileRight] = 0.2 + 0.12 * Math.sin(t * 0.6);
  head = [0.03 * Math.sin(t * 0.7), 0.1 * Math.sin(t * 0.45), 0.02 * Math.sin(t * 0.5)];
}

function frame() {
  const ms = performance.now();
  readFace(ms);
  if (ms - lastSeen > 1500) idle(ms / 1000);
  for (let i = 0; i < NAMES.length; i++) now[i] += (target[i] - now[i]) * 0.45;
  for (const mesh of meshes) {
    const map = mesh.userData.map, inf = mesh.morphTargetInfluences;
    for (let i = 0; i < map.length; i++) if (map[i] >= 0) inf[map[i]] = now[i];
  }
  for (let k = 0; k < 3; k++) headNow[k] += (head[k] - headNow[k]) * 0.3;
  if (T.avatar.debugHead) headNow = T.avatar.debugHead.slice();     // só para testes
  headEuler.set(headNow[0], headNow[1], headNow[2], 'YXZ');
  headU.uHeadRot.value.setFromMatrix4(headMtx.makeRotationFromEuler(headEuler));
  renderer.render(scene, camera);
  // Pede o quadro à mão: com a janela minimizada o navegador não entrega os quadros sozinho e o vídeo congelava.
  if (outTrack && outTrack.requestFrame) outTrack.requestFrame();
}

// O relógio fica num worker: com a aba em segundo plano, o do próprio navegador para e o personagem congelaria.
// O worker só marca o próximo quadro depois que este terminou, para não empilhar quadros num aparelho lento.
function startTicker() {
  stopTicker();
  const step = 1000 / FPS;
  let alive = true, worker = null;
  const run = () => {
    if (!alive) return;
    const t0 = performance.now();
    try { frame(); } catch (_) { /* um quadro ruim não derruba o personagem */ }
    const wait = Math.max(4, step - (performance.now() - t0));
    if (worker) worker.postMessage(wait); else setTimeout(run, wait);
  };
  try {
    const src = 'onmessage=(e)=>setTimeout(()=>postMessage(0),e.data)';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = run;
  } catch (_) { worker = null; }
  ticker = { stop: () => { alive = false; if (worker) worker.terminate(); } };
  run();
}
function stopTicker() { if (ticker) ticker.stop(); ticker = null; }

// Recebe a câmera aberta e devolve a faixa de vídeo do personagem.
async function start(cameraStream, id, quality) {
  stop();
  const [w, h] = SIZE[quality] || [1280, 720];
  setup(w, h);
  await Promise.all([loadCharacter(id), loadTracker()]);
  video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.srcObject = cameraStream;
  await video.play().catch(() => {});
  lastVideoTime = -1; lastSeen = -1e9;
  frame();
  outTrack = canvas.captureStream(0).getVideoTracks()[0];
  if (!outTrack.requestFrame) { outTrack.stop(); outTrack = canvas.captureStream(FPS).getVideoTracks()[0]; }
  frame();
  startTicker();
  log('ligado: ' + (CAST[id] || id) + ' ' + w + 'x' + h);
  return outTrack;
}

function stop() {
  stopTicker();
  if (outTrack) { outTrack.stop(); outTrack = null; }
  if (video) { video.srcObject = null; video = null; }
}

T.avatar = { CAST, start, stop, get active() { return !!outTrack; } };
