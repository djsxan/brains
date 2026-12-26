// O rosto: tudo o que transforma voz, câmera e emoção em expressão. Não desenha nada; a cena usa os números daqui.
//   ouvir()     tira da voz as formas da boca (vogais, lábios fechados, chiado), a melodia e a força
//   Camera      aprende o rosto parado de cada pessoa e estica as expressões até o curso todo
//   EMO         as emoções, cada uma com rosto, movimento, cor e fervura
//   Molas       leva o rosto de um estado ao outro com peso: olho é rápido, sobrancelha demora, bochecha balança
//   talhar()    formas extras esculpidas em qualquer cabeça ao carregar: olhos saltados, bocão, queixo caído, cuca inchada
import * as THREE from '../vendor/three.module.js';

export const USED = ['eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight',
  'mouthSmileLeft', 'mouthSmileRight', 'cheekSquintLeft', 'cheekSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawOpen', 'mouthFunnel', 'mouthPucker',
  'mouthStretchLeft', 'mouthStretchRight', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight',
  'eyeLookDownLeft', 'eyeLookDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthClose', 'mouthPressLeft', 'mouthPressRight', 'noseSneerLeft', 'noseSneerRight', 'cheekPuff', 'mouthFrownLeft', 'mouthFrownRight',
  'eyeSquintLeft', 'eyeSquintRight', 'mouthLeft', 'mouthRight', 'jawLeft', 'jawRight', 'jawForward', 'mouthShrugUpper', 'mouthShrugLower', 'mouthDimpleLeft', 'mouthDimpleRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'tongueOut', 'olhao', 'bocao', 'queixo', 'cuca'];
export const U = Object.fromEntries(USED.map((n, i) => [n, i]));
const N = USED.length, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), suave = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

// ---------- formas esculpidas ----------
const EXTRAS = ['olhao', 'bocao', 'queixo', 'cuca'];
// Recebe o modelo já medido (A: âncoras do rosto) e acrescenta as formas em todas as malhas pelo mesmo campo no espaço:
// pele, cílios, sobrancelha, olho e cabelo se movem juntos, então nada fura nada.
export function talhar(root, A) {
  const v = new THREE.Vector3(), d = new THREE.Vector3(), inv = new THREE.Matrix3(), malhas = []; root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh && !/suit|shirt|dress|cloth|jacket|coat|sweater|blouse/i.test(((o.material && o.material.name) || '') + o.name)) malhas.push(o); });
  const nome = (o) => ((o.material && o.material.name) || '') + o.name, pele = malhas.find((o) => /body|base|skin/i.test(nome(o)) && !/teeth/i.test(nome(o)) && o.morphTargetDictionary);
  const B = { x: A.cx, y: A.noseY - 0.035, z: A.noseZ - 0.012 };                        // a boca: o centro do que o bico move
  if (pele && pele.morphTargetDictionary.mouthPucker !== undefined) {
    const pos = pele.geometry.attributes.position, m = pele.geometry.morphAttributes.position[pele.morphTargetDictionary.mouthPucker]; let s = 0, x = 0, y = 0, z = 0;
    for (let i = 0; i < pos.count; i++) { const w = Math.hypot(m.getX(i), m.getY(i), m.getZ(i)) ** 2; if (!w) continue; v.fromBufferAttribute(pos, i).applyMatrix4(pele.matrixWorld); s += w; x += v.x * w; y += v.y * w; z += v.z * w; }
    if (s) { B.x = x / s; B.y = y / s; B.z = z / s; }
  }
  A.boca = B;
  const lente = (cx, cy, cz, r0, k) => { const x = v.x - cx, y = v.y - cy, z = v.z - cz, f = k * Math.exp(-(x * x + y * y + z * z) / (r0 * r0)); d.x += x * f; d.y += y * f; d.z += z * f; };
  const olhoZ = A.eyeZ - A.eyeR, campo = {
    olhao() { lente(A.cx - A.eyeX, A.eyeY, olhoZ, 0.027, 0.5); lente(A.cx + A.eyeX, A.eyeY, olhoZ, 0.027, 0.5); },
    bocao() { lente(B.x, B.y, B.z - 0.01, 0.04, 0.5); },
    queixo() { d.y -= 0.022 * suave((B.y - 0.002 - v.y) / 0.045) * suave((v.z - A.cz + 0.05) / 0.07); },
    cuca() { const k = 0.24 * suave((v.y - A.eyeY - 0.022) / 0.05); d.x += (v.x - A.cx) * k; d.y += (v.y - A.eyeY - 0.022) * k * 1.1; d.z += (v.z - A.cz) * k; },
  };
  for (const o of malhas) {
    const g = o.geometry; if (g.userData.talhada) { o.updateMorphTargets(); continue; }
    g.userData.talhada = true; const pos = g.attributes.position, lista = g.morphAttributes.position || (g.morphAttributes.position = []), dic = o.morphTargetDictionary || {}, nomes = Object.keys(dic).sort((a, b) => dic[a] - dic[b]);
    if (/brow/i.test(nome(o))) alisarSobrancelha(o, lista, A);
    if (/short03/i.test(nome(o))) aparar(o, A);                      // este corte tem uma franja que caía em cima do olho
    inv.setFromMatrix4(o.matrixWorld).invert();
    for (const n of EXTRAS) {
      const a = new Float32Array(pos.count * 3); let algo = 0;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); d.set(0, 0, 0); campo[n](); algo = Math.max(algo, Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z)); d.applyMatrix3(inv); a[i * 3] = d.x; a[i * 3 + 1] = d.y; a[i * 3 + 2] = d.z; }
      if (algo < 2e-4) continue;
      const at = new THREE.BufferAttribute(a, 3); at.name = n; lista.push(at); nomes.push(n);
    }
    g.morphTargetsRelative = true; if (!lista.length) delete g.morphAttributes.position;
    o.morphTargetInfluences = lista.map(() => 0); o.morphTargetDictionary = Object.fromEntries(nomes.map((n, i) => [n, i])); o.userData.nomes = nomes;
  }
}
// Franja acima dos olhos: o que descia além da sobrancelha, na frente do rosto, é recolhido para cima.
function aparar(o, A) {
  const pos = o.geometry.attributes.position, v = new THREE.Vector3(), inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), teto = A.eyeY + A.eyeR + 0.014;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const k = suave((v.z - (A.eyeZ - 0.035)) / 0.02) * suave((A.eyeX + 0.045 - Math.abs(v.x - A.cx)) / 0.015), d = teto - v.y; if (k <= 0 || d <= 0) continue;
    v.y += d * k * 1.1; v.z -= d * k * 0.15; v.applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true; o.geometry.computeBoundingSphere();
}
// A sobrancelha é uma tirinha colada na pele; quando a testa desce, a borda de cima anda menos que a de baixo e ela virava
// um risco. Aqui cada pedaço anda inteiro (a média dos vizinhos ao longo da tira) e um fio à frente da pele.
function alisarSobrancelha(o, lista, A) {
  const pos = o.geometry.attributes.position, n = pos.count, X = Array.from({ length: n }, (_, i) => pos.getX(i)), meio = (Math.min(...X) + Math.max(...X)) / 2;
  for (const m of lista) {
    const D = Array.from({ length: n }, (_, i) => [m.getX(i), m.getY(i), m.getZ(i)]);
    for (let i = 0; i < n; i++) {
      let s = 0, x = 0, y = 0, z = -1e9;
      for (let j = 0; j < n; j++) { if ((X[i] - meio) * (X[j] - meio) < 0) continue; const q = (X[i] - X[j]) / 0.0035, w = Math.exp(-q * q); if (w < 0.01) continue; s += w; x += D[j][0] * w; y += D[j][1] * w; if (w > 0.3) z = Math.max(z, D[j][2]); }
      y /= s; m.setXYZ(i, x / s, y, z + Math.min(0.0012, Math.abs(y) * 0.25));
    }
    m.needsUpdate = true;
  }
}

// ---------- a voz ----------
// Predição linear: acha as ressonâncias da garganta e da boca (F1 e F2), que são o que distingue uma vogal da outra.
// F1 sobe quando a boca abre; F2 sobe quando a língua vai para a frente (i, ê) e desce quando o lábio arredonda (ô, u).
const ORD = 12, R = new Float64Array(ORD + 1), lpc = new Float64Array(ORD + 1), tmp = new Float64Array(ORD + 1), jan = new Float32Array(1024), env = new Float32Array(76);
export function formantes(w, sr) {
  const D = Math.max(1, Math.round(sr / 11000)), fs = sr / D, n = Math.min(jan.length, Math.floor(fs * 0.032), Math.floor(w.length / D) - 1), ini = w.length - n * D; let ant = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++) s += w[ini + i * D + k] || 0; s /= D; jan[i] = (s - 0.94 * ant) * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (n - 1))); ant = s; }
  for (let k = 0; k <= ORD; k++) { let s = 0; for (let i = k; i < n; i++) s += jan[i] * jan[i - k]; R[k] = s; }
  if (R[0] < 1e-9) return null;
  R[0] *= 1.0005; lpc.fill(0); lpc[0] = 1; let e = R[0];
  for (let i = 1; i <= ORD; i++) { let a = R[i]; for (let j = 1; j < i; j++) a += lpc[j] * R[i - j]; const k = -a / e; tmp.set(lpc); for (let j = 1; j < i; j++) lpc[j] = tmp[j] + k * tmp[i - j]; lpc[i] = k; e *= 1 - k * k; if (e <= 0) return null; }
  // a curva de resposta, de 150 a 3900 Hz, e os dois primeiros picos
  for (let q = 0; q < 76; q++) { const om = 2 * Math.PI * (150 + q * 50) / fs; let re = 1, im = 0; for (let j = 1; j <= ORD; j++) { re += lpc[j] * Math.cos(om * j); im -= lpc[j] * Math.sin(om * j); } env[q] = -10 * Math.log10(re * re + im * im + 1e-12); }
  const picos = []; for (let q = 1; q < 75; q++) if (env[q] > env[q - 1] && env[q] >= env[q + 1]) { const a = env[q - 1], b = env[q], c = env[q + 1], dq = (a - c) / (2 * (a - 2 * b + c) || 1); picos.push([150 + (q + dq) * 50, b]); }
  let f1 = 0, f2 = 0, a1 = 0, a2 = -60;
  for (const [f, a] of picos) { if (!f1) { if (f >= 200 && f < 1050) { f1 = f; a1 = a; } } else if (f - f1 > 180 && f < 3000) { f2 = f; a2 = a; break; } }
  if (f1 && !f2) { f2 = f1 + 300; a2 = a1 - 6; }           // ô e u: os dois picos se fundem num só, grave
  // m, b, v: som grave que sai abafado, sem o meio (que o u tem) nem o agudo (que o i tem). É a boca fechada soando.
  const faixa = (a, b) => { let t = 0, q = 0; for (let f = a; f <= b; f += (b - a) / 4) { const om = 2 * Math.PI * f / fs, c2 = 2 * Math.cos(om); let s1 = 0, s2 = 0; for (let i = 0; i < n; i++) { const s0 = jan[i] + c2 * s1 - s2; s2 = s1; s1 = s0; } t += s1 * s1 + s2 * s2 - c2 * s1 * s2; q++; } return 10 * Math.log10(t / q + 1e-12); };
  const g = faixa(170, 380), abafa = clamp((g - faixa(520, 980) + 8 - 11) / 6) * clamp((g - faixa(2700, 3900) + 18.5 - 20) / 6);
  return f1 ? { f1, f2, abafa } : null;
}
// Altura da voz por autocorrelação, com o som reduzido a um quarto das amostras. Devolve 0 quando não há nota clara (chiado, sopro).
const corr = new Float32Array(400);
export function altura(p, w, taxa) {
  const n = w.length >> 2, d = p.dec || (p.dec = new Float32Array(n));
  for (let i = 0; i < n; i++) d[i] = (w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3]) * 0.25;
  const sr = taxa / 4, lo = Math.floor(sr / 480), hi = Math.min(n >> 1, corr.length - 1, Math.ceil(sr / 75)), m = n - hi;
  let e0 = 0; for (let i = 0; i < m; i++) e0 += d[i] * d[i];
  let best = 0;
  for (let L = lo; L <= hi; L++) { let s = 0, e1 = 0; for (let i = 0; i < m; i++) { s += d[i] * d[i + L]; e1 += d[i + L] * d[i + L]; } const r = s / Math.sqrt(e0 * e1 + 1e-12); corr[L] = r; if (r > best) best = r; }
  if (best < 0.55) return 0;
  for (let L = lo; L <= hi; L++) if (corr[L] > best * 0.9 && corr[L] >= corr[L + 1]) return sr / L;       // o primeiro pico forte, para não cair uma oitava
  return 0;
}
export const calada = () => ({ ab: 0, arr: 0, est: 0, fech: 0, sib: 0, fv: 0 });
// w: o som mais recente (2048 amostras). Preenche p.jaw (força da voz, 0 a 1), p.v (formas da boca) e p.tone (melodia).
export function ouvir(p, w, sr, now) {
  const V = p.v || (p.v = calada()), L = w.length, bloco = Math.round(sr * 0.011); p.jaw = 0;
  let sum = 0, dif = 0; for (let i = L - bloco; i < L; i++) { sum += w[i] * w[i]; const q = w[i] - w[i - 1]; dif += q * q; }
  const rms = Math.sqrt(sum / bloco), chia = dif / (sum + 1e-12) * (sr / 48000) ** 2;                    // quanto da energia é agudo
  if (p.noise === undefined) p.noise = 0.004;
  p.noise = rms < p.noise ? rms * 0.3 + p.noise * 0.7 : Math.min(0.03, p.noise * 1.0015 + 1e-6);      // desce rápido, sobe bem devagar
  const gate = Math.max(0.008, p.noise * 3), db = 20 * Math.log10(Math.max(rms, 1e-6) / gate);
  p.nivel = Math.max(db, p.nivel === undefined ? 0 : p.nivel - 0.25);                                     // o nível da frase, que cai devagar
  const vivo = now - (p.somAt || -1e9), rel = db - p.nivel;
  if (db > 3) p.somAt = now;
  const passo = (k, alvo, sobe, desce = sobe) => { V[k] += (alvo - V[k]) * (alvo > V[k] ? sobe : desce); };
  if (db <= 0 || (rel < -17 && vivo > 40)) {               // sem som: se foi agora, no meio da frase, é p, b, t, k: os lábios encostam
    const fecho = vivo < 170 ? 0.75 : 0; passo('fech', fecho, 0.7, 0.35); passo('sib', 0, 0.5); passo('fv', 0, 0.5); if (vivo > 170) { passo('ab', 0, 0.3); passo('arr', 0, 0.2); passo('est', 0, 0.25); } p.quer = 0; return;
  }
  const forte = clamp((db + 2) / 24), sib = clamp((chia - 0.1) / 0.22);
  passo('sib', sib * (rel > -14 ? 1 : 0.4), 0.75, 0.6); passo('fv', sib > 0.4 && rel < -13 ? 0.8 : 0, 0.6, 0.5);
  if (sib < 0.45) {
    const F = formantes(w, sr);
    if (F) {
      const k = p.f0m && p.f0m > 7.35 ? 1.14 : 1, f1 = F.f1 / k, f2 = F.f2 / k;                            // voz aguda, garganta menor: tudo sobe junto
      p.F = [f1, f2, F.abafa];
      const ab = suave((f1 - 290) / 430) * (1 - F.abafa * 0.6), arr = clamp((1330 - f2) / 480) * clamp((740 - f1) / 230), est = clamp((f2 - 1500) / 750) * (1 - ab * 0.45);
      const nasal = F.abafa * (1 - arr * 0.95);
      passo('ab', ab, 0.78); passo('arr', arr, 0.72); passo('est', est, 0.72); passo('fech', nasal, 0.8, 0.8);
    } else passo('fech', 0, 0.6);
  } else { passo('ab', 0.05, 0.5); passo('fech', 0, 0.8); }
  p.jaw = forte;
  // A melodia da fala: a altura da voz comparada com a altura habitual da própria pessoa.
  // A altura habitual é uma mediana que anda devagar: uma risada aguda não muda o normal de ninguém.
  if (forte > 0.2 && sib < 0.4 && (p.tick = (p.tick || 0) + 1) % 2 === 0) {
    const f = altura(p, w, sr);
    if (f) { const lf = Math.log2(f); p.f0n = (p.f0n || 0) + 1; p.f0m = p.f0m === undefined ? lf : p.f0n < 25 ? p.f0m + (lf - p.f0m) * 0.08 : p.f0m + Math.sign(lf - p.f0m) * Math.min(0.004, Math.abs(lf - p.f0m)); const alvo = clamp((lf - p.f0m) * 2.2, -1, 1), antes = p.tone || 0; p.tone = antes + (alvo - antes) * 0.55; p.sobe = (p.sobe || 0) * 0.7 + (p.tone - antes) * 0.3; p.voiced = now; }
  }
}
// Voz de mentira (ensaio e lobby): sílabas do português, com consoante, vogal e duração.
const VOGAIS = [[0.95, 0, 0.15, 0.32], [0.55, 0, 0.6, 0.22], [0.15, 0, 1, 0.15], [0.55, 0.75, 0, 0.18], [0.12, 1, 0, 0.13]];
export function silaba() { let r = Math.random(), v = VOGAIS[0]; for (const q of VOGAIS) { if ((r -= q[3]) < 0) { v = q; break; } } const c = Math.random(); return { v, c: c < 0.22 ? 'fech' : c < 0.38 ? 'sib' : c < 0.44 ? 'fv' : '', dur: 150 + Math.random() * 90 }; }
export function daSilaba(s, d, amp) {
  const o = calada(); if (!s || d < 0 || d > s.dur + 60) return { jaw: 0, v: o };
  const cons = s.c ? 1 - suave((d - 45) / 35) : 0, e = suave(d / 60) * (1 - suave((d - s.dur * 0.6) / (s.dur * 0.4 + 60)));
  o.ab = s.v[0]; o.arr = s.v[1]; o.est = s.v[2]; if (s.c) o[s.c] = cons * (s.c === 'fech' ? 1 : 0.8);
  return { jaw: amp * Math.max(e * (1 - cons * 0.8), 0.13), v: o };
}
// As formas da voz viram lábios e queixo. Entra por cima da emoção: quem fala rindo continua rindo, mas a boca articula.
export function articular(tg, V, forca) {
  if (!V) return; const f = clamp(forca * 2.2), s = Math.max(f, V.fech * 0.9, V.sib * 0.7), mais = (n, x) => { if (tg[U[n]] < x) tg[U[n]] = x; }, dois = (n, x) => { mais(n + 'Left', x); mais(n + 'Right', x); };
  if (s < 0.01) return;
  const a = Math.pow(clamp(forca), 0.65) * (0.2 + 0.8 * V.ab) * (1 - V.sib * 0.6), livre = 1 - V.fech, arr = V.arr * f * livre, est = V.est * f * livre;
  for (const n of ['mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthDimpleLeft', 'mouthDimpleRight']) tg[U[n]] *= 1 - arr * 0.55;
  mais('jawOpen', a * 0.62); tg[U.jawOpen] *= 1 - V.fech * 0.92;
  mais('mouthFunnel', arr * (0.4 + 0.45 * V.ab)); mais('mouthPucker', arr * (0.9 - 0.65 * V.ab));
  dois('mouthStretch', est * 0.36 + V.sib * 0.16 * s); dois('mouthSmile', est * 0.17); dois('mouthDimple', est * 0.15);
  dois('mouthUpperUp', (a * 0.2 + est * 0.16) * livre + V.sib * 0.2 * s + V.fv * 0.28); dois('mouthLowerDown', (a * 0.3 + est * 0.14) * livre + V.sib * 0.34 * s * (1 - V.fv));
  dois('mouthPress', V.fech * 0.5); mais('mouthRollLower', V.fech * 0.3 + V.fv * 0.65); mais('mouthRollUpper', V.fech * 0.28);
}

// ---------- a câmera ----------
// Cada rosto parado dá números diferentes (uma sobrancelha baixa já conta como brava). Aqui o app aprende o neutro da pessoa e
// até onde cada músculo dela costuma ir, e devolve tudo de 0 a 1. Lado a lado: esquerda e direita separadas.
const FAIXA = { browInnerUp: 0.55, browOuterUpLeft: 0.5, browOuterUpRight: 0.5, browDownLeft: 0.45, browDownRight: 0.45, mouthSmileLeft: 0.75, mouthSmileRight: 0.75, mouthFrownLeft: 0.22, mouthFrownRight: 0.22,
  noseSneerLeft: 0.16, noseSneerRight: 0.16, cheekPuff: 0.2, eyeWideLeft: 0.32, eyeWideRight: 0.32, eyeSquintLeft: 0.6, eyeSquintRight: 0.6, mouthPucker: 0.9, mouthFunnel: 0.38, jawOpen: 0.7, mouthPressLeft: 0.4, mouthPressRight: 0.4,
  mouthStretchLeft: 0.35, mouthStretchRight: 0.35, mouthUpperUpLeft: 0.5, mouthUpperUpRight: 0.5, mouthLowerDownLeft: 0.5, mouthLowerDownRight: 0.5, mouthShrugLower: 0.5, mouthShrugUpper: 0.4, mouthRollLower: 0.35, mouthRollUpper: 0.25,
  mouthLeft: 0.35, mouthRight: 0.35, mouthDimpleLeft: 0.3, mouthDimpleRight: 0.3, jawLeft: 0.25, jawRight: 0.25, jawForward: 0.2 };
export const CAM = ['eyeBlinkLeft', 'eyeBlinkRight', ...Object.keys(FAIXA)];
const PAR = (n) => (/Left$/.test(n) ? n.replace(/Left$/, 'Right') : /Right$/.test(n) ? n.replace(/Right$/, 'Left') : n), ESPELHO = CAM.map((n) => CAM.indexOf(PAR(n)));
class Filtro {                                              // One Euro: parado, tira o tremor; em movimento, não atrasa
  constructor(min, beta) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; }
  passo(v, dt) { if (this.x === null) { this.x = v; return v; } const a = (c) => 1 / (1 + 1 / (2 * Math.PI * c * dt)), d = (v - this.x) / dt; this.dx += (d - this.dx) * a(1); this.x += (v - this.x) * a(this.min + this.beta * Math.abs(this.dx)); return this.x; }
}
export class Camera {
  constructor() { this.b = {}; this.pico = {}; this.f = {}; this.n = 0; this.t = 0; this.pose = [0, 0, 0]; this.olho = [0, 0]; }
  fil(k, v, dt, min = 1.6, beta = 0.6) { return (this.f[k] || (this.f[k] = new Filtro(min, beta))).passo(v, dt); }
  // s: as notas do MediaPipe; e: a rotação da cabeça. Devolve [guinada, inclinação, tombo, olhar x, olhar y, ...CAM].
  ler(s, e, now) {
    const dt = clamp((now - this.t) / 1000, 0.01, 0.2), cedo = this.n++ < 25; this.t = now;
    const lento = cedo ? 0.15 : dt / 40, out = [];
    const pose = [e.y, e.x, e.z].map((v, i) => { const c = this.pose[i]; if (cedo || Math.abs(v - c) < 0.3) this.pose[i] += (v - c) * lento; return this.fil('p' + i, (v - this.pose[i]) * (i ? 0.95 : 1.05), dt, 1.2, 1.4); });      // câmera de lado: o "de frente" é para onde a pessoa olha mais
    const gx = ((s.eyeLookOutLeft + s.eyeLookInRight) - (s.eyeLookInLeft + s.eyeLookOutRight)) / 2, gy = ((s.eyeLookUpLeft + s.eyeLookUpRight) - (s.eyeLookDownLeft + s.eyeLookDownRight)) / 2;
    [gx, gy].forEach((v, i) => { const c = this.olho[i]; if (cedo || Math.abs(v - c) < 0.35) this.olho[i] += (v - c) * lento; });
    out.push(...pose, clamp(this.fil('gx', (gx - this.olho[0]) * 1.5, dt, 2.5, 2), -1, 1), clamp(this.fil('gy', (gy - this.olho[1]) * 1.4, dt, 2.5, 2), -1, 1));
    // pálpebras: olhar para baixo também fecha um pouco, e não é piscada
    const baixo = clamp((this.olho[1] - gy) * 0.5, 0, 0.3), lid = (k) => { const v = s[k], c = this.b[k] === undefined ? v : this.b[k]; this.b[k] = c + (v - c) * (v < c ? 0.1 : cedo ? 0.1 : 0.0004); return clamp((v - c - baixo - 0.08) / (Math.max(0.55, c + 0.32) - c - 0.08)); };
    let l = lid('eyeBlinkLeft'), r = lid('eyeBlinkRight'); if (l > 0.75 && r < 0.6 && l - r > 0.3) r *= 0.2; else if (r > 0.75 && l < 0.6 && r - l > 0.3) l *= 0.2; else if (Math.abs(l - r) < 0.35) l = r = Math.max(l, r); out.push(l > 0.7 ? 1 : l, r > 0.7 ? 1 : r);      // um olho só é piscadela; diferença pequena é erro
    for (const k in FAIXA) {
      const v = s[k] || 0, c = this.b[k] === undefined ? v : this.b[k]; this.b[k] = cedo ? c + (v - c) * 0.12 : c + (v - c) * (v < c ? 0.03 : 0.0003);
      this.pico[k] = Math.max(v, (this.pico[k] || FAIXA[k] * 0.85) * (1 - dt / 900));
      const teto = Math.max(c + 0.1, clamp(this.pico[k], FAIXA[k] * 0.6, 1)); out.push(clamp((this.fil(k, v, dt, 2, 1.5) - c - 0.025) / (teto - c - 0.025)));
    }
    return out.map((v, i) => Math.round(v * (i < 5 ? 1000 : 100)) / (i < 5 ? 1000 : 100));
  }
}
// O rosto recebido da câmera entra no boneco; eu: na minha tela eu me vejo como num espelho. Exagera de propósito: aqui é humor.
export function daCamera(tg, f, eu) {
  for (let i = 0; i < CAM.length; i++) tg[U[CAM[i]]] = f[5 + (eu ? ESPELHO[i] : i)] || 0;
  const g = (n) => tg[U[n]], par = (n) => (g(n + 'Left') + g(n + 'Right')) / 2, bota = (n, v) => { tg[U[n]] = Math.max(tg[U[n]], v); };
  const espanto = par('eyeWide') * Math.max(g('browInnerUp'), par('browOuterUp')), sorri = par('mouthSmile');
  bota('olhao', clamp((espanto - 0.2) * 1.1)); bota('bocao', clamp((g('jawOpen') - 0.6) * 1.6) * 0.8); bota('queixo', clamp((g('jawOpen') - 0.65) * 1.6) * (1 - sorri) * 0.8);
  for (const s of ['Left', 'Right']) { bota('cheekSquint' + s, g('mouthSmile' + s) * 0.7); tg[U['mouthFrown' + s]] *= 1 - sorri; tg[U['browDown' + s]] *= 1 - g('browInnerUp') * 0.6; }
}

// ---------- emoções ----------
// Cada emoção é um rosto inteiro (várias formas ao mesmo tempo) mais um jeito de mexer a cabeça. Entra em camadas (olho,
// testa, boca), segura com um tremor de vida e sai devagar, a boca por último. cor: tinge a pele; ferve: bolhas na água.
export const H = { yaw: 0, pitch: 0, roll: 0, bob: 0, sq: 0 };
const B = (o) => { const r = {}; for (const k in o) { if (U[k] !== undefined) r[k] = o[k]; else { r[k + 'Left'] = r[k + 'Right'] = o[k]; } } return r; };
const olhar = (tg, x, y) => { const r = Math.max(0, x), l = Math.max(0, -x); tg[U.eyeLookOutLeft] = r; tg[U.eyeLookInRight] = r; tg[U.eyeLookInLeft] = l; tg[U.eyeLookOutRight] = l; tg[U.eyeLookUpLeft] = tg[U.eyeLookUpRight] = Math.max(0, y); tg[U.eyeLookDownLeft] = tg[U.eyeLookDownRight] = Math.max(0, -y); };
const onda = (e, n) => Math.sin(e * Math.PI * n);
export const EMO = {
  riso: { dur: 2600, in: 260, out: 850, w: B({ mouthSmile: 1, cheekSquint: 0.9, eyeSquint: 0.8, eyeBlink: 0.35, browInnerUp: 0.45, browOuterUp: 0.3, mouthUpperUp: 0.5, mouthDimple: 0.4, bocao: 0.25 }),
    move(a, e, t, tg, p) { const h = Math.sin(t * 29); tg[U.jawOpen] = Math.max(tg[U.jawOpen], a * (0.4 + 0.2 * h)); H.pitch = (-0.1 + h * 0.025) * a; H.bob = h * 0.005 * a; H.sq = h * 0.012 * a; H.roll = Math.sin(t * 2.3 + p.seed) * 0.07 * a; p.solta = 0.06 * a; } },
  gargalhada: { dur: 3800, in: 220, out: 950, pop: 0.4, cor: [1.1, 0.86, 0.84], w: B({ mouthSmile: 1.1, cheekSquint: 1, eyeSquint: 0.95, eyeBlink: 0.95, browInnerUp: 0.8, browOuterUp: 0.4, mouthUpperUp: 0.7, mouthLowerDown: 0.5, bocao: 0.75, queixo: 0.3 }),
    move(a, e, t, tg, p) { const r = 1 - e * 0.5, h = Math.sin(t * 27 * (1 - e * 0.25)), cai = suave((e - 0.62) / 0.3); tg[U.jawOpen] = Math.max(tg[U.jawOpen], a * (0.72 + 0.24 * h) * r); H.pitch = (-0.34 * (1 - cai) + 0.16 * cai + h * 0.045) * a; H.bob = h * 0.009 * a; H.sq = h * 0.03 * a; H.roll = Math.sin(t * 3.1 + p.seed) * 0.13 * a; p.solta = 0.2 * a; if (e > 0.4) p.lagrima = 0.05 * a; } },
  sorriso: { dur: 2800, in: 430, out: 1000, w: B({ browInnerUp: 0.25, mouthSmile: 0.9, cheekSquint: 0.8, eyeSquint: 0.5, mouthDimple: 0.4, browOuterUp: 0.15, mouthUpperUp: 0.25 }), move(a, e, t, tg, p) { H.roll = 0.07 * a * p.lado; H.pitch = -0.03 * a; } },
  sorrisinho: { dur: 1900, in: 380, out: 850, w: B({ mouthSmile: 0.45, cheekSquint: 0.4, eyeSquint: 0.18, mouthDimple: 0.3 }) },
  aperto: { dur: 1200, w: B({ mouthPress: 0.8, mouthDimple: 0.6, browInnerUp: 0.2, mouthRollLower: 0.3 }) },
  surpresa: { dur: 1900, in: 90, out: 520, sim: 1, pop: 1, w: B({ eyeWide: 1, browInnerUp: 1.2, browOuterUp: 0.7, jawOpen: 0.5, mouthFunnel: 0.25, olhao: 0.45, queixo: 0.3 }), move(a, e) { const salto = Math.exp(-e * 9); H.pitch = -0.1 * a; H.bob = 0.005 * a * salto; H.sq = 0.05 * a * salto; } },
  susto: { dur: 1600, in: 45, out: 600, sim: 1, pop: 1, cor: [0.9, 0.98, 1.06], w: B({ eyeWide: 1, browInnerUp: 1.35, browOuterUp: 0.4, browDown: 0.38, jawOpen: 0.55, mouthStretch: 1.05, mouthLowerDown: 0.6, mouthFrown: 0.25, olhao: 1, bocao: 0.45, queixo: 0.3 }), move(a, e, t, tg, p) { const salto = Math.exp(-e * 7); H.pitch = -0.17 * a; H.bob = 0.008 * a * salto; H.sq = 0.1 * a * salto; H.yaw = Math.sin(t * 62) * 0.02 * a; p.solta = 0.35 * a * salto; } },
  caraca: { dur: 3200, in: 420, out: 700, sim: 1, pop: 0.6, w: B({ eyeWide: 0.75, browInnerUp: 0.9, browOuterUp: 0.7, jawOpen: 0.85, queixo: 1, olhao: 0.35, bocao: 0.2 }), move(a, e, t) { H.pitch = -0.05 * a; H.yaw = onda(clamp(e * 1.4), 3) * 0.05 * a; H.sq = 0.03 * a; } },
  raiva: { dur: 2800, cor: [1.12, 0.68, 0.62], ferve: 1, agua: [0.85, 0.07, 0.03], in: 240, out: 800, w: B({ browDown: 1.05, noseSneer: 0.5, eyeWide: 0.45, eyeSquint: 0.3, mouthPress: 0.55, mouthRollUpper: 0.25, mouthFrown: 0.45, jawForward: 0.6, mouthStretch: 0.35, mouthLowerDown: 0.45, mouthUpperUp: 0.3, cuca: 0.12 }),
    move(a, e, t) { H.pitch = 0.1 * a; H.yaw = Math.sin(t * 47) * 0.014 * a; H.sq = Math.sin(t * 41) * 0.006 * a; } },
  triste: { dur: 3600, in: 600, out: 1300, w: B({ browInnerUp: 1.15, browDown: 0.3, mouthFrown: 1.05, eyeBlink: 0.3, cheekSquint: 0.18, mouthShrugLower: 0.65, eyeLookDown: 0.5, mouthPress: 0.15, olhao: 0.25 }), move(a, e, t, tg, p) { H.pitch = 0.17 * a; H.roll = 0.09 * a * p.lado; H.bob = -0.006 * a; H.sq = -0.015 * a; } },
  choro: { dur: 4400, in: 420, out: 1200, cor: [1.12, 0.84, 0.82], w: B({ browInnerUp: 1.2, mouthFrown: 1, eyeBlink: 0.72, eyeSquint: 0.25, cheekSquint: 0.6, mouthStretch: 0.7, mouthLowerDown: 0.7, mouthShrugLower: 0.5, noseSneer: 0.25, bocao: 0.35 }),
    move(a, e, t, tg, p) { const s = Math.sin(t * 7.5), soluco = Math.max(0, Math.sin(t * 2.6)) ** 6; tg[U.jawOpen] = Math.max(tg[U.jawOpen], a * (0.32 + 0.14 * s)); H.pitch = (0.1 - soluco * 0.16) * a; H.bob = soluco * 0.012 * a; H.roll = Math.sin(t * 1.7) * 0.08 * a; H.sq = soluco * 0.03 * a; p.lagrima = 0.3 * a; } },
  nojo: { dur: 2600, in: 220, out: 750, cor: [0.82, 1.02, 0.68], w: B({ noseSneer: 1.15, mouthUpperUp: 0.85, browDown: 0.6, eyeSquint: 0.7, cheekSquint: 0.45, mouthFrown: 0.6, mouthShrugLower: 0.5, tongueOut: 0.35, jawOpen: 0.3, mouthLowerDown: 0.4 }), move(a, e, t, tg, p) { olhar(tg, 0.4 * p.lado * a, -0.15 * a); H.yaw = -0.24 * a * p.lado; H.pitch = -0.07 * a; H.roll = 0.08 * a * p.lado; if (e > 0.5) H.yaw += Math.sin(t * 24) * 0.02 * a; } },
  duvida: { dur: 2800, in: 300, out: 700, w: { browOuterUpLeft: 1.3, browInnerUp: 0.35, browDownRight: 0.9, eyeSquintRight: 0.75, eyeWideLeft: 0.4, mouthLeft: 0.7, mouthPressLeft: 0.5, mouthDimpleLeft: 0.5 }, move(a) { H.roll = 0.17 * a; H.yaw = 0.09 * a; H.pitch = -0.02 * a; } },
  deboche: { dur: 2600, in: 260, w: { browOuterUpLeft: 1.2, browOuterUpRight: 0.3, browInnerUp: 0.2, eyeBlinkLeft: 0.32, eyeBlinkRight: 0.42, mouthSmileLeft: 0.95, mouthDimpleLeft: 0.7, mouthLeft: 0.35, cheekSquintLeft: 0.5, mouthPressRight: 0.4 }, move(a, e, t) { H.roll = -0.1 * a; H.pitch = -0.11 * a; H.yaw = 0.12 * a + onda(e, 4) * 0.02 * a; } },
  pensando: { dur: 3600, in: 300, w: { browOuterUpRight: 0.7, browDownLeft: 0.5, browInnerUp: 0.25, eyeSquintLeft: 0.35, mouthPucker: 0.55, mouthRight: 0.6, cuca: 0.75 }, move(a, e, t, tg, p) { olhar(tg, (0.55 + Math.sin(t * 1.3) * 0.2) * a, 0.65 * a); H.roll = -0.1 * a; H.pitch = -0.08 * a; tg[U.cuca] *= 0.82 + 0.18 * Math.sin(t * 9); p.solta = 0.03 * a; } },
  vergonha: { dur: 3000, in: 380, out: 900, cor: [1.24, 0.66, 0.68], w: B({ mouthPress: 0.55, mouthSmile: 0.45, mouthRollLower: 0.4, browInnerUp: 0.85, eyeBlink: 0.2, cheekSquint: 0.4, mouthDimple: 0.4 }), move(a, e, t, tg, p) { olhar(tg, -0.6 * p.lado * a * (e > 0.45 && e < 0.65 ? 0 : 1), -0.45 * a); H.pitch = 0.16 * a; H.yaw = 0.2 * p.lado * a; H.roll = 0.08 * p.lado * a; H.bob = -0.008 * a; } },
  bocejo: { dur: 4200, in: 700, out: 700, w: B({ browInnerUp: 0.7, browOuterUp: 0.4 }), move(a, e, t, tg) { const b = suave(e / 0.35) * (1 - suave((e - 0.62) / 0.2)); tg[U.jawOpen] = Math.max(tg[U.jawOpen], b); tg[U.queixo] = b * 0.9; tg[U.bocao] = b * 0.35; tg[U.mouthFunnel] = b * 0.4; tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = Math.max(tg[U.eyeBlinkLeft], suave(b * 1.4)); for (const s of ['Left', 'Right']) { tg[U['eyeSquint' + s]] = b * 0.6; tg[U['noseSneer' + s]] = b * 0.35; } H.pitch = (-0.24 * b + 0.05 * (1 - b)) * a; H.roll = 0.08 * b * a; H.sq = 0.035 * b * a; } },
  zonzo: { dur: 3400, in: 300, cor: [0.92, 1.03, 0.84], w: B({ browInnerUp: 0.6, mouthStretch: 0.35, mouthLowerDown: 0.25, jawOpen: 0.22, eyeBlink: 0.12, eyeWide: 0.3, olhao: 0.35 }), move(a, e, t, tg, p) { olhar(tg, Math.sin(t * 7) * 0.85 * a, Math.cos(t * 7) * 0.7 * a); H.roll = Math.sin(t * 3.5) * 0.2 * a; H.pitch = Math.cos(t * 3.5) * 0.1 * a; H.yaw = Math.sin(t * 3.5 + 1) * 0.12 * a; p.solta = 0.05 * a; } },
  tedio: { dur: 3200, in: 320, w: B({ eyeBlink: 0.45, mouthShrugUpper: 0.5, mouthPress: 0.3, browInnerUp: 0.3, browOuterUp: 0.25, mouthFrown: 0.35 }),
    move(a, e, t, tg) { const up = Math.sin(clamp(e * 1.6) * Math.PI); olhar(tg, Math.cos(clamp(e * 1.6) * Math.PI) * -0.75 * a * (up > 0.02 ? 1 : 0), up * a); if (up > 0.3) tg[U.eyeBlinkLeft] = tg[U.eyeBlinkRight] = 0.15 * a; if (e > 0.55) tg[U.cheekPuff] = Math.sin((e - 0.55) / 0.45 * Math.PI) * a; H.roll = 0.13 * a; H.pitch = (-0.09 * up + 0.05) * a; } },
  lingua: { dur: 2200, w: B({ tongueOut: 1, jawOpen: 0.5, eyeSquint: 0.55, mouthSmile: 0.6, cheekSquint: 0.5, browOuterUp: 0.6, browInnerUp: 0.4, mouthLowerDown: 0.75, bocao: 0.3 }), move(a, e, t) { H.roll = Math.sin(t * 9) * 0.1 * a; H.pitch = -0.05 * a; } },
  piscadela: { dur: 1300, in: 110, w: { eyeBlinkLeft: 1, eyeSquintLeft: 1, cheekSquintLeft: 1, mouthSmileLeft: 0.95, mouthSmileRight: 0.25, browOuterUpRight: 0.9, browDownLeft: 0.3, mouthDimpleLeft: 0.5, mouthLeft: 0.2 }, move(a) { H.roll = 0.13 * a; H.yaw = 0.08 * a; H.pitch = 0.03 * a; } },
  beijo: { dur: 1900, w: B({ mouthPucker: 1, mouthFunnel: 0.3, eyeBlink: 0.6, browInnerUp: 0.55, browOuterUp: 0.3, bocao: 0.45 }), move(a, e, t, tg, p) { const b = Math.sin(clamp((e - 0.35) / 0.3) * Math.PI); H.pitch = (0.02 - b * 0.09) * a; H.bob = b * 0.008 * a; H.sq = b * 0.03 * a; H.roll = 0.08 * p.lado * a; if (b > 0.8) p.solta = 0.12; } },
  ai: { dur: 1700, in: 60, out: 550, sim: 1, cor: [1.1, 0.8, 0.78], w: B({ eyeBlink: 1, eyeSquint: 1, browDown: 0.75, mouthStretch: 1.1, noseSneer: 0.5, cheekSquint: 0.8, mouthLowerDown: 0.7, mouthUpperUp: 0.35, jawOpen: 0.18, bocao: 0.3 }), move(a, e, t, tg, p) { H.pitch = 0.08 * a; H.roll = -0.12 * a * p.lado; H.sq = -0.05 * a * Math.exp(-e * 3); H.yaw = Math.sin(t * 50) * 0.01 * a; } },
  aceno: { dur: 950, w: B({ browInnerUp: 0.15 }), move(a, e) { H.pitch = onda(e, 2) * 0.1 * a; } },
  sim: { dur: 1500, w: B({ mouthSmile: 0.4, browOuterUp: 0.4, browInnerUp: 0.35, eyeBlink: 0.12 }), move(a, e) { H.pitch = onda(e, 5) * 0.16 * a; } },
  nao: { dur: 1700, w: B({ mouthPress: 0.5, browDown: 0.5, mouthFrown: 0.5, eyeBlink: 0.2, mouthShrugLower: 0.4 }), move(a, e) { H.yaw = onda(e, 5) * 0.27 * a; } },
  pergunta: { dur: 1400, in: 200, out: 550, w: B({ browInnerUp: 0.7, browOuterUp: 0.7, eyeWide: 0.4, mouthPress: 0.1 }), move(a, e, t, tg, p) { H.roll = 0.1 * a * p.lado; H.pitch = -0.05 * a; H.bob = 0.004 * a; } },
  espia: { dur: 2600, w: B({ eyeWide: 0.6, browInnerUp: 0.5, mouthPress: 0.4, olhao: 0.2 }), move(a, e, t, tg) { olhar(tg, onda(e, 4) * 0.85 * a, 0); H.yaw = Math.sin(e * Math.PI * 4 - 0.6) * 0.12 * a; } },
};
// Atraso de cada camada, em ms. O olho vai primeiro; na sobrancelha a ponta de fora puxa e a de dentro segue; depois nariz e bochecha; a boca chega por último.
const FAIXAS = USED.map((n) => (/^eye|olhao/.test(n) ? 0 : /^browOuter/.test(n) ? 25 : /^brow|cuca/.test(n) ? 60 : /^(nose|cheek)/.test(n) ? 80 : 105));
const GUARDA = /^(eyeBlink|jawOpen|eyeLook)/, SOLTAS = USED.map((n, i) => (GUARDA.test(n) ? -1 : i)).filter((i) => i >= 0);
const LADO = USED.map((n) => (/Left$/.test(n) ? 1 : /Right$/.test(n) ? -1 : 0));
export const LIMITE = USED.map((n) => (/^(brow|mouth(Smile|Frown|Left|Right|Dimple|Stretch|Shrug)|noseSneer|cheekPuff|jaw(Left|Right|Forward))/.test(n) ? 1.35 : 1));      // pálpebra, olhar e queixo não podem passar de 1
export function emotar(p, kind, amp = 1, delay = 0, dur = 0, auto = false) {
  if (!p || !EMO[kind]) return;
  if (auto) amp *= (JEITO[p.dressed] || JEITO.t1).anima || 1;                 // cada um reage do seu tamanho
  const now = performance.now(), e = p.emo, busy = e && now < e.at + e.dur;
  if (auto && busy && !e.auto) return;                                   // careta pedida pela pessoa não é atropelada
  if (busy && e.kind === kind && now > e.at) { e.dur = Math.max(e.dur, now - e.at + (dur || EMO[kind].dur) * 0.7); e.amp = Math.max(e.amp, Math.min(1, amp)); return; }   // a mesma de novo: estica
  if (emotar.espia) emotar.espia(p, kind, auto, delay);          // para os testes medirem a conversa
  // Reação involuntária (susto, surpresa, dor) sai quase simétrica; as de propósito (dúvida, deboche, sorriso social) saem tortas.
  p.emo = { kind, at: now + delay, dur: (dur || EMO[kind].dur) * (0.92 + Math.random() * 0.16), amp: Math.min(1, amp), auto, torto: (0.08 + Math.random() * 0.14) * (EMO[kind].sim ? 0.3 : 1) * (Math.random() < 0.7 ? p.lado || 1 : -(p.lado || 1)) };
  if (!EMO[kind].pop && !p.live && Math.random() < 0.4 && now - (p.blink || 0) > 900) p.blink = now + delay + 30;      // muda o pensamento, pisca
}
const RESTO = { alegre: B({ mouthSmile: 0.3, cheekSquint: 0.22, mouthDimple: 0.15 }), triste: B({ browInnerUp: 0.45, mouthFrown: 0.28 }), bravo: B({ browDown: 0.4, mouthPress: 0.22, noseSneer: 0.12 }), espanto: B({ eyeWide: 0.22, browInnerUp: 0.3, browOuterUp: 0.2 }) };
const FAMILIA = { riso: 'alegre', gargalhada: 'alegre', sorriso: 'alegre', lingua: 'alegre', piscadela: 'alegre', beijo: 'alegre', vergonha: 'alegre', triste: 'triste', choro: 'triste', raiva: 'bravo', nojo: 'bravo', ai: 'bravo', surpresa: 'espanto', susto: 'espanto', caraca: 'espanto' };
const cinza = [1, 1, 1];
export function sentir(p, tg, now, t) {
  H.yaw = H.pitch = H.roll = H.bob = H.sq = 0; p.solta = p.lagrima = 0; p.alvoCor = cinza; p.alvoFerve = 0; p.agua = null;
  // O que fica depois: ninguém passa da gargalhada à cara neutra de uma vez. Um resto da emoção dura alguns segundos.
  if (p.resto) { const r = p.resto, a = 1 - (now - r.at) / r.dur; if (a <= 0) p.resto = null; else { const w = RESTO[r.fam], k = suave(a) * r.amp; for (const n in w) { const i = U[n]; if (tg[i] < w[n] * k) tg[i] = w[n] * k; } } }
  const e = p.emo; if (!e) return;
  const x = now - e.at; if (x < 0) return; if (x > e.dur) { if (!p.live) p.blink = now + 40; const fam = FAMILIA[e.kind]; if (fam) p.resto = { fam, at: now - 300, dur: e.auto ? 3800 : 6500, amp: e.amp * (e.auto ? 0.7 : 1) }; p.emo = null; return; }
  // Tempos: a expressão espontânea entra mais devagar e sai bem mais devagar que a careta pedida (um sorriso de verdade leva
  // perto de meio segundo para abrir e desmancha sem pressa). No auge ela não fica parada: o sorriso, sobretudo, ondula.
  const D = EMO[e.kind], alegre = FAMILIA[e.kind] === 'alegre'; let entra = (D.in || 160) * (e.auto ? 1.35 : 1), sai = (D.out || 480) * (e.auto ? 1.4 : 1); { const cabe = e.dur * 0.82 / (entra + sai); if (cabe < 1) { entra *= cabe; sai *= cabe; } }
  const vida = 1 + (Math.sin(t * 3.1) + Math.sin(t * 5.3 + 1)) * (alegre ? 0.055 : 0.03), env = (atraso) => suave(Math.min((x - atraso) / entra, (e.dur - x + atraso * 0.6) / sai)) * e.amp, a = env(0);
  for (const i of SOLTAS) tg[i] *= 1 - a * 0.8;
  const big = e.auto ? 1 : 1.25;                          // careta pedida é caricata; a espontânea é contida
  for (const k in D.w) {
    const i = U[k]; let w = D.w[k] * env(FAIXAS[i] + (LADO[i] * e.torto < 0 ? 26 : 0)) * vida * (LIMITE[i] > 1 ? big : 1) * (1 + LADO[i] * e.torto);      // o lado mais fraco também chega um pouco depois
    if (e.auto && i >= U.olhao) w *= 0.6;
    if (tg[i] < w) tg[i] = w;
  }
  if (D.move) D.move(a, x / e.dur, t, tg, p);
  // Antes de arregalar, o olho pisca: é o reflexo do susto, e serve de antecipação. Com o olho arregalado ninguém pisca; a piscada vem no fim.
  if (D.pop) { if (x < 120) { const b = suave(1 - x / 120) * 0.9 * D.pop * (e.auto ? 0.7 : 1); tg[U.eyeBlinkLeft] = Math.max(tg[U.eyeBlinkLeft], b); tg[U.eyeBlinkRight] = Math.max(tg[U.eyeBlinkRight], b); } if (a > 0.5) { p.blinkAt = Math.max(p.blinkAt || 0, now + 350); if (x > 140) p.semPiscar = now + 200; } }
  if (D.cor) p.alvoCor = D.cor.map((c) => 1 + (c - 1) * a * (e.auto ? 0.5 : 1)); if (D.ferve) p.alvoFerve = D.ferve * a; if (D.agua) p.agua = [D.agua, a * (e.auto ? 0.45 : 0.92)];
}

// ---------- molas ----------
// Cada músculo tem o seu peso. As formas esculpidas balançam: o olho salta e volta, a cuca treme como gelatina.
const PESO = USED.map((n) => (/^eyeBlink/.test(n) ? [62, 1] : /^eyeLook/.test(n) ? [55, 0.95] : /^(eyeWide|eyeSquint)/.test(n) ? [26, 0.8] : /^brow/.test(n) ? [17, 0.66] : /^jawOpen/.test(n) ? [42, 0.88] : /^(cheek|nose)/.test(n) ? [18, 0.75] : /^(olhao|bocao|queixo|cuca)/.test(n) ? [15, 0.42] : /^tongue/.test(n) ? [20, 0.6] : [36, 0.85]));
export function molas(cur, vel, alvo, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n;
  for (let i = 0; i < N; i++) { const [w, z] = PESO[i], t = alvo[i], k = w * w, c = 2 * z * w; let x = cur[i], v = vel[i]; if (Math.abs(x - t) < 1e-4 && Math.abs(v) < 1e-3) { cur[i] = t; vel[i] = 0; continue; } for (let s = 0; s < n; s++) { v = (v + k * (t - x) * h) / (1 + c * h); x += v * h; } cur[i] = x; vel[i] = v; }
}
export class Mola { constructor(w, z) { this.w = w; this.z = z; this.x = 0; this.v = 0; } ir(t, dt) { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let s = 0; s < n; s++) { this.v = (this.v + this.w * this.w * (t - this.x) * h) / (1 + 2 * this.z * this.w * h); this.x += this.v * h; } return this.x; } }

// ---------- o jeito de cada um ----------
// neutro: corrige o rosto de repouso (vários nascem com cara de bravo). modo: a cara de quando não está fazendo nada.
// anima: o tamanho das reações espontâneas. riso: o quanto o riso dos outros pega. bc: como costuma dar sinal de que está ouvindo.
export const JEITO = {
  capita: { anima: 0.8, riso: 0.7, bc: ['aceno', 'aperto', 'duvida', 'aceno'], neutro: { browInnerUp: 0.35 }, modo: { mouthPressLeft: 0.15 } },                                  // sisuda
  forasteiro: { anima: 0.85, riso: 0.8, bc: ['duvida', 'deboche', 'aceno', 'aperto'], neutro: { browInnerUp: 0.3 }, modo: { eyeSquintLeft: 0.15, eyeSquintRight: 0.2, mouthDimpleLeft: 0.25 } },      // desconfiado
  cientista: { anima: 1.1, riso: 1, bc: ['pergunta', 'aceno', 'sim', 'duvida'], neutro: { browInnerUp: 0.32 }, modo: { browOuterUpLeft: 0.2, browOuterUpRight: 0.2 } },                         // curiosa
  viajante: { anima: 1.25, riso: 1.4, bc: ['sorrisinho', 'sim', 'sorriso', 'aceno'], neutro: { browInnerUp: 0.4 }, modo: { mouthSmileLeft: 0.12, mouthSmileRight: 0.12 } },                    // alegre
  diplomata: { anima: 1, riso: 1, bc: ['sorrisinho', 'aceno', 'sim', 'aceno'], neutro: { browInnerUp: 0.2 }, modo: { mouthSmileLeft: 0.1, mouthSmileRight: 0.14, eyeBlinkLeft: 0.06, eyeBlinkRight: 0.06 } },      // educada
  anciao: { anima: 0.9, riso: 1.1, bc: ['aceno', 'sorrisinho', 'aceno', 'sim'], neutro: { browInnerUp: 0.4 }, modo: { mouthSmileLeft: 0.12, mouthSmileRight: 0.08, eyeSquintLeft: 0.1, eyeSquintRight: 0.1 } },   // bonachão
  mecanico: { anima: 1.3, riso: 1.5, bc: ['deboche', 'sorrisinho', 'aceno', 'sim'], neutro: { browInnerUp: 0.15 }, modo: { mouthSmileRight: 0.15 } },                                            // espalhafatoso
  piloto: { anima: 1.15, riso: 1.1, bc: ['deboche', 'piscadela', 'aceno', 'sorrisinho'], neutro: { browInnerUp: 0.25 }, modo: { mouthSmileLeft: 0.12, browOuterUpRight: 0.12 } },                   // convencido
  t1: { anima: 1, riso: 1, bc: ['aceno', 'sorrisinho', 'sim', 'aperto'], neutro: {}, modo: { mouthSmileLeft: 0.1, mouthSmileRight: 0.1 } }, t2: { anima: 1, riso: 1, bc: ['aceno', 'sorrisinho', 'deboche', 'sim'], neutro: {}, modo: { mouthSmileLeft: 0.12, mouthSmileRight: 0.06 } },
  t3: { anima: 1, riso: 1, bc: ['aceno', 'sorrisinho', 'sim', 'aperto'], neutro: {}, modo: { mouthSmileLeft: 0.12, mouthSmileRight: 0.12 } },
};
