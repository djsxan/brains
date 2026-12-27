// Modo caos do programa: um talk show de TV pública que dá errado de propósito. Nada aqui muda a chamada comum.
// - O cenário quebra: letreiros caem ou ficam pendurados, objetos tombam, o vidro racha, um cano solta vapor, chovem
//   pedaços do teto e faíscas. Volta tudo ao lugar no fim da abertura, depois do intervalo e quando o modo desliga.
// - Interrupções sem explicação (um figurante de papelão que atravessa a cena, uma placa que sobe, confete fora de hora,
//   apagão, tremor). Saem do relógio, não de sorteio, para todos os aparelhos verem a mesma coisa na mesma hora.
// - Sabotagens que o anfitrião dispara em cima de alguém: luz na cara, buzina, pote tremendo.
// A cena entrega o que este módulo precisa em `c` (ver createCaos em cena.js).
import * as THREE from '../vendor/three.module.js';

const G = -5.2, N = 260;
const PLACAS = ['APLAUSOS', 'RIA AGORA', 'SOCORRO', 'CORTA!', 'ISSO VAI AO AR?', 'SEM PATROCÍNIO', 'FINJA INTERESSE'];
const mistura = (n) => { let x = (n ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

function papelao(w, h, pinta) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const g = cv.getContext('2d');
  g.fillStyle = '#b98d58'; g.fillRect(0, 0, cv.width, cv.height); for (let y = 0; y < cv.height; y += 7) { g.fillStyle = `rgba(70,44,16,${0.04 + (y % 21 ? 0.02 : 0.08)})`; g.fillRect(0, y, cv.width, 2); }
  g.strokeStyle = 'rgba(60,36,12,.5)'; g.lineWidth = 6; g.strokeRect(3, 3, cv.width - 6, cv.height - 6); pinta(g, cv.width, cv.height);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide, transparent: true, depthTest: false })); m.renderOrder = 60; return m;      // papelão passa na frente de tudo, potes inclusive
}

export function createCaos(c) {
  const grupo = new THREE.Group(); c.scene.add(grupo);
  // ---------- partículas: faíscas, confete, estilhaços e vapor num lote só ----------
  const pts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: false }), N), P = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), cor = new THREE.Color();
  for (let i = 0; i < N; i++) { P.push({ vida: 0 }); m4.makeScale(0, 0, 0); pts.setMatrixAt(i, m4); pts.setColorAt(i, cor.setRGB(0, 0, 0)); } pts.frustumCulled = false; pts.renderOrder = 5; grupo.add(pts);
  let prox = 0;
  const solta = (x, y, z, vx, vy, vz, vida, tam, r, g, b, peso = 1, gira = 6) => { const i = prox, p = P[i]; prox = (prox + 1) % N; Object.assign(p, { x, y, z, vx, vy, vz, vida, v0: vida, tam, peso, gira, a: Math.random() * 6 }); pts.setColorAt(i, cor.setRGB(r, g, b)); pts.instanceColor.needsUpdate = true; };
  const faiscas = (x, y, z, n = 26) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 1.8; solta(x, y, z, Math.cos(a) * v, Math.abs(Math.sin(a)) * v + 0.4, (Math.random() - 0.3) * 0.8, 0.35 + Math.random() * 0.5, 0.012 + Math.random() * 0.012, 2.4, 1.5 + Math.random() * 0.6, 0.4, 1, 0); } };
  const entulho = (n = 30, x0 = -2, x1 = 2) => { for (let i = 0; i < n; i++) { const k = 0.1 + Math.random() * 0.14; solta(x0 + Math.random() * (x1 - x0), 1.5 + Math.random() * 0.8, -0.3 + Math.random() * 0.9, (Math.random() - 0.5) * 0.5, -Math.random() * 0.6, 0, 2.6, 0.03 + Math.random() * 0.07, k, k * 1.08, k * 1.2, 1, 5); } };
  const confete = (n = 110) => { const tons = [[1.3, 0.25, 0.6], [0.2, 1.1, 1.2], [1.3, 1.05, 0.2], [0.5, 1.2, 0.4], [1.2, 0.5, 0.15]]; for (let i = 0; i < n; i++) { const t = tons[i % 5]; solta(-2.2 + Math.random() * 4.4, 1.4 + Math.random() * 1.2, 0.2 + Math.random() * 0.7, (Math.random() - 0.5) * 0.4, -0.1 - Math.random() * 0.4, 0, 4.2, 0.022 + Math.random() * 0.02, t[0], t[1], t[2], 0.22, 9); } };
  const vapor = (x, y, z) => { for (let i = 0; i < 5; i++) solta(x + (Math.random() - 0.5) * 0.05, y, z, (Math.random() - 0.5) * 0.25, 0.5 + Math.random() * 0.5, 0.2, 0.9 + Math.random() * 0.4, 0.025 + Math.random() * 0.03, 0.2, 0.22, 0.25, -0.12, 1); };

  // ---------- corpos: o que cai, fica pendurado ou tomba ----------
  const corpos = new Map();                                // objeto -> { p0, r0, modo, t, v, w, lado }
  const pega = (o, modo, lado = Math.random() < 0.5 ? -1 : 1) => { if (!o || !o.visible || corpos.has(o)) return false; corpos.set(o, { p0: o.position.clone(), r0: o.rotation.clone(), modo, t: 0, lado, v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.5, 0.25), w: (Math.random() - 0.5) * 5 }); o.getWorldPosition(v3); faiscas(v3.x, v3.y, v3.z + 0.1); c.som('quebra'); c.treme(380, 0.012); return true; };
  // rachadura no vidro e jato de vapor
  const rt = document.createElement('canvas'); rt.width = rt.height = 512; { const g = rt.getContext('2d'); g.strokeStyle = 'rgba(235,245,255,.85)'; g.lineCap = 'round'; const ramo = (x, y, a, n, l) => { for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = Math.max(0.6, n - i) * 0.55; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (Math.random() < 0.3 && n > 2) ramo(nx, ny, a + (Math.random() - 0.5) * 1.6, n - 2, l * 0.8); x = nx; y = ny; a += (Math.random() - 0.5) * 0.7; } }; for (let i = 0; i < 11; i++) ramo(256, 256, i * 0.571 + Math.random() * 0.3, 7, 26 + Math.random() * 16); }
  const racha = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rt), transparent: true, depthWrite: false, toneMapped: false })); racha.visible = false; racha.renderOrder = 2; grupo.add(racha);
  let jato = null;

  // ---------- figurante e placa de papelão ----------
  const figurante = papelao(0.62, 1.05, (g, w, h) => { g.strokeStyle = '#23170c'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.arc(w / 2, h * 0.22, w * 0.16, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w / 2, h * 0.34); g.lineTo(w / 2, h * 0.66); g.moveTo(w * 0.2, h * 0.44); g.lineTo(w * 0.8, h * 0.4); g.moveTo(w / 2, h * 0.66); g.lineTo(w * 0.28, h * 0.92); g.moveTo(w / 2, h * 0.66); g.lineTo(w * 0.74, h * 0.92); g.stroke(); g.fillStyle = '#23170c'; g.beginPath(); g.arc(w * 0.44, h * 0.2, 7, 0, 7); g.arc(w * 0.57, h * 0.2, 7, 0, 7); g.fill(); g.lineWidth = 7; g.beginPath(); g.arc(w / 2, h * 0.25, w * 0.07, 0.2, 2.9); g.stroke(); g.font = '700 44px "Brainshow Caps", "Bebas Neue", Impact, sans-serif'; g.textAlign = 'center'; g.fillText('FIGURANTE', w / 2, h * 0.985); });
  figurante.visible = false; figurante.castShadow = true; grupo.add(figurante);
  const placa = new THREE.Group(), cabo = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.6, 0.02), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9, transparent: true, depthTest: false })); cabo.renderOrder = 59; cabo.position.y = -0.95; placa.add(cabo); placa.visible = false; grupo.add(placa);
  let face = null, cena = null;                            // cena: a interrupção em andamento { tipo, t, ... }
  const mostraPlaca = (txt) => { if (face) { placa.remove(face); face.geometry.dispose(); face.material.map.dispose(); face.material.dispose(); } face = papelao(0.95, 0.36, (g, w, h) => { g.fillStyle = '#23170c'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 150; do { px -= 8; g.font = `700 ${px}px "Brainshow Caps", "Bebas Neue", Impact, sans-serif`; } while (g.measureText(txt).width > w - 50 && px > 40); g.fillText(txt, w / 2, h / 2 + 6); }); placa.add(face); };

  // ---------- estado ----------
  let ligado = false, nivel = 0, balde = 0, apagao = 0, trem = new Map(), introFeita = null, inclina = 0, planoVisto = null, silencioAt = 0;
  const alvos = () => { const s = c.studio(), p = c.props(), n = c.neon(); return [[s && s.pecas.noAr, 'pende'], [p.clock && p.clock.g, 'tomba'], [s && s.pecas.freq, 'cai'], [p.radio && p.radio.g, 'tomba'], [n, 'pende'], [s && s.pecas.mic, 'cai'], [p.caixa && p.caixa.g, 'tomba'], [s && s.pecas.rack, 'cai']]; };
  function quebraUm() { const l = alvos(); for (let i = 0; i < l.length; i++) { const [o, modo] = l[(nivel + i) % l.length]; if (o && o.visible && pega(o, modo)) { nivel++; return true; } } return false; }
  function rachar() { const s = c.studio(); if (!s || !s.pecas.janela.visible || racha.visible) return; s.pecas.janela.getWorldPosition(v3); racha.position.set(v3.x + (Math.random() - 0.5) * 1.6, v3.y + (Math.random() - 0.5) * 0.3, v3.z + 0.02); racha.rotation.z = Math.random() * 6; racha.visible = true; c.som('vidro'); c.treme(300, 0.01); }
  function conserta() {
    for (const [o, b] of corpos) { o.position.copy(b.p0); o.rotation.copy(b.r0); } corpos.clear(); racha.visible = false; jato = null; nivel = 0; apagao = 0; cena = null; figurante.visible = placa.visible = false; inclina = 0;
    for (const [p] of trem) { p.jar.rotation.z = 0; } trem.clear(); for (const p of P) p.vida = 0;
  }
  function interrompe(tipo, semente) {
    if (tipo === 'figurante') { const lado = mistura(semente) < 0.5 ? -1 : 1; cena = { tipo, t: 0, lado }; figurante.visible = true; }
    else if (tipo === 'placa') { mostraPlaca(PLACAS[Math.floor(mistura(semente + 3) * PLACAS.length)]); cena = { tipo, t: 0, x: (mistura(semente + 5) - 0.5) * 2.2 }; placa.visible = true; }
    else if (tipo === 'confete') { confete(); c.som('corneta'); }
    else if (tipo === 'apagao') { apagao = 1.6; c.som('apagao'); }
    else if (tipo === 'tremor') { c.treme(1500, 0.02); entulho(34); for (const p of c.people().values()) if (p.online) { trem.set(p, 1.8); c.emote(p, 'surpresa', 0.8, Math.random() * 300, 1500, true); } c.som('quebra'); }
    else if (tipo === 'vapor') { const s = c.studio(); if (s) { jato = { x: (mistura(semente + 7) - 0.5) * 2.4, y: s.pecas.muro.position.y - 0.6, t: 4 }; c.som('vapor'); } }
    else if (tipo === 'vidro') rachar();
    else quebraUm();
  }
  const ROTEIRO = ['queda', 'placa', 'tremor', 'figurante', 'queda', 'confete', 'vidro', 'apagao', 'queda', 'vapor', 'placa', 'figurante'];

  return {
    get ligado() { return ligado; }, get inclina() { return inclina; }, get apagao() { return apagao > 0 ? Math.min(1, apagao * 4) : 0; },
    liga(on) { if (on === ligado) return; ligado = on; conserta(); balde = 0; },
    conserta, teste: (tipo, semente = 1) => interrompe(tipo, semente),
    // sabotagem do anfitrião em cima de alguém
    sabota(tipo, p) {
      if (!ligado) return;
      if (tipo === 'treme' && p) { trem.set(p, 2.6); c.emote(p, 'susto', 1, 0, 1800, true); c.som('quebra'); }
      else if (tipo === 'luz' && p) { c.flash(1, 1, 0.95, 0.7); c.emote(p, 'surpresa', 1, 0, 2200, true); c.close(p); }
      else if (tipo === 'buzina' && p) { c.treme(800, 0.016); c.emote(p, 'susto', 1, 0, 2000, true); c.close(p); }
      else if (tipo === 'quebra') { quebraUm(); entulho(14); }
    },
    // erro de direção: de vez em quando o corte vai para a pessoa errada, e o quadro sai torto
    erra(quem, todos) { if (!ligado || Math.random() > 0.24) return null; const l = todos.filter((p) => p !== quem); return l.length ? l[Math.floor(Math.random() * l.length)] : null; },
    update(now, dt, show, intro, plano, falando) {
      if (!ligado) return;
      // abertura: o cenário vai abaixo junto com a música e volta inteiro no corte final
      if (intro) {
        if (introFeita !== intro) { introFeita = intro; intro.caos = 0; conserta(); }
        const e = now - intro.at, passos = [1400, 2600, 3800, 5000, 6100, 6848, 7065, 7391, 7900, 8600, 9300];
        while (intro.caos < passos.length && e >= passos[intro.caos]) { const i = intro.caos++; if (i === 5 || i === 9) rachar(); else if (i === 6) { entulho(40); c.treme(900, 0.02); } else if (i === 8) { confete(60); entulho(24); } else quebraUm(); }
        if (e > 1400) c.treme(120, 0.004 + 0.012 * Math.min(1, e / 8000));
        if (e > 10600 && corpos.size) { conserta(); c.flash(1, 1, 1, 0.9); }
      } else if (show.on && !show.brk) {
        const b = Math.floor(Date.now() / 24000); if (!balde) balde = b; else if (b !== balde) { balde = b; interrompe(ROTEIRO[Math.floor(mistura(b) * ROTEIRO.length)], b); }
        if (plano !== planoVisto) { planoVisto = plano; inclina = plano && Math.random() < 0.3 ? (Math.random() - 0.5) * 0.3 : 0; }
        // silêncio: a câmera aproveita para encarar alguém de perto, devagar
        if (falando) silencioAt = now; else if (now - silencioAt > 4200) { silencioAt = now + 16000; const l = [...c.people().values()].filter((p) => p.online); if (l.length) c.encara(l[Math.floor(Math.random() * l.length)]); }
      } else if (corpos.size || racha.visible) conserta();      // intervalo ou programa fora do ar: cenário novo
      // corpos
      for (const [o, b] of corpos) {
        b.t += dt;
        if (b.modo === 'cai') { b.v.y += G * dt; o.position.addScaledVector(b.v, dt); o.rotation.z += b.w * dt; }
        else if (b.modo === 'pende') { o.rotation.z = b.r0.z + b.lado * (0.42 + 0.3 * Math.exp(-1.3 * b.t) * Math.cos(6.5 * b.t)); o.position.y = b.p0.y - Math.min(0.09, b.t * 0.5); }
        else { const k = Math.min(1, b.t * 2.6), q = k < 1 ? k * k : 1 + 0.06 * Math.exp(-4 * (b.t - 0.385)) * Math.sin(18 * b.t); o.rotation.z = b.r0.z + b.lado * 1.5 * q; o.position.y = b.p0.y + 0.05 * Math.sin(Math.PI * Math.min(1, k)); }
      }
      if (jato) { jato.t -= dt; if (Math.random() < dt * 40) vapor(jato.x, jato.y, -0.8); if (jato.t <= 0) jato = null; }
      if (apagao > 0) apagao -= dt;
      for (const [p, t] of trem) { if (t <= 0 || !p.jar) { if (p.jar) p.jar.rotation.z = 0; trem.delete(p); continue; } trem.set(p, t - dt); p.jar.rotation.z = Math.sin(now * 0.07) * 0.05 * Math.min(1, t); }
      // interrupção em andamento
      if (cena) {
        cena.t += dt;
        if (cena.tipo === 'figurante') { const u = cena.t / 6.5; figurante.position.set(cena.lado * (3.2 - 6.4 * u), -0.25 + Math.abs(Math.sin(cena.t * 5)) * 0.05, 0.85); figurante.rotation.z = Math.sin(cena.t * 5) * 0.06; if (u >= 1) { figurante.visible = false; cena = null; } }
        else if (cena.tipo === 'placa') { const sobe = Math.min(1, cena.t * 2.2), desce = Math.max(0, (cena.t - 3.4) * 2.6), y = -1.75 + 1.25 * (sobe * (2 - sobe)) - 1.6 * desce * desce; placa.position.set(cena.x, y, 0.8); placa.rotation.z = Math.sin(cena.t * 7) * 0.07 * (1 - desce); if (desce >= 1) { placa.visible = false; cena = null; } }
      }
      // partículas
      for (let i = 0; i < N; i++) {
        const p = P[i]; if (p.vida <= 0) continue; p.vida -= dt;
        if (p.vida <= 0) { m4.makeScale(0, 0, 0); pts.setMatrixAt(i, m4); continue; }
        p.vy += G * p.peso * dt; if (p.peso < 0.5 && p.peso > 0) { p.vx += Math.sin(now * 0.004 + i) * dt * 0.6; p.vy = Math.max(p.vy, -0.55); }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.gira * dt;
        const k = p.peso < 0 ? p.tam * (1 + (1 - p.vida / p.v0) * 1.6) * Math.min(1, p.vida * 3) : p.tam * Math.min(1, p.vida * 4);
        q4.setFromEuler(e3.set(p.peso < 0 ? 0 : p.a * 0.7, p.peso < 0 ? 0 : p.a, p.a)); m4.compose(v3.set(p.x, p.y, p.z), q4, s3.set(k, p.gira > 8 ? k * 0.55 : k, k)); pts.setMatrixAt(i, m4);
      }
      pts.instanceMatrix.needsUpdate = true; pts.material.opacity = 1;
    },
  };
}
