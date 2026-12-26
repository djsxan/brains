// Painel sonoro do programa. Os efeitos são feitos na hora, por síntese. A abertura e o "voltamos" são temas de big band
// compostos para o Brains e gravados com instrumentos de domínio público (créditos no README); sem o arquivo, entra a síntese.
// Cada aparelho toca o efeito por conta própria; pela rede só passa o nome do efeito.
(() => {
  const T = (window.Telepatia = window.Telepatia || {});
  let ctx = null, out = null, loop = null;

  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
      out = ctx.createGain(); out.gain.value = 0.5; out.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const noiseBuf = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  let nb = null;
  // Uma nota: tipo de onda, frequência (pode deslizar até f2), início, duração, volume.
  function tone(type, f, t, dur, vol, f2, dest) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || out); o.start(t); o.stop(t + dur + 0.05); return o;
  }
  // Um sopro de ruído filtrado: palmas, pratos, chiados.
  function hiss(t, dur, vol, kind, freq, q, dest) {
    nb = nb || noiseBuf();
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; s.loop = true; f.type = kind; f.frequency.value = freq; f.Q.value = q || 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest || out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const faixas = {}; let abertura = null;
  function carrega() { audio(); for (const id of ['vinheta', 'volta']) if (!faixas[id]) { faixas[id] = 'indo'; fetch('sons/' + id + '.mp3?v=0.39.0').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => ctx.decodeAudioData(b)).then((b) => { faixas[id] = b; }).catch(() => { faixas[id] = null; }); } }
  function gravada(id, t) {
    const b = faixas[id]; if (!b || !b.duration) return false; if (abertura) { try { abertura.g.gain.setTargetAtTime(0.0001, t, 0.08); } catch (_) { /* já parou */ } }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = 0.62; s.connect(g).connect(ctx.destination); s.start(t); abertura = { s, g }; s.onended = () => { if (abertura && abertura.s === s) abertura = null; }; return true;
  }
  const N = (semis) => 261.63 * Math.pow(2, semis / 12);          // nota a partir do dó central

  const FX = {
    vinheta: { nome: 'Vinheta', icone: '🎬', toca(t) {
      if (gravada('volta', t)) return;                     // no botão da mesa, a versão curta
      [0, 4, 7, 12, 16].forEach((n, i) => { tone('sawtooth', N(n), t + i * 0.11, 0.22, 0.16); tone('square', N(n + 12), t + i * 0.11, 0.12, 0.05); });
      [0, 4, 7, 12].forEach((n) => { tone('sawtooth', N(n), t + 0.62, 1.3, 0.13); tone('triangle', N(n - 12), t + 0.62, 1.3, 0.16); });
      tone('sine', 110, t + 0.62, 0.5, 0.5, 45); hiss(t + 0.62, 1.4, 0.2, 'highpass', 6000); hiss(t, 0.6, 0.05, 'bandpass', 900, 0.6);
    } },
    volta: { nome: 'Voltamos', icone: '📺', toca(t) { if (gravada('volta', t)) return; [7, 12, 16].forEach((n, i) => tone('triangle', N(n), t + i * 0.13, 0.3, 0.22)); [0, 7, 16].forEach((n) => tone('sawtooth', N(n), t + 0.42, 0.7, 0.1)); hiss(t + 0.42, 0.7, 0.12, 'highpass', 7000); } },
    aplausos: { nome: 'Aplausos', icone: '👏', toca(t) {
      for (let i = 0; i < 150; i++) { const at = t + Math.random() * 3.2, env = Math.min(1, (at - t) * 2.5) * Math.min(1, (t + 3.6 - at) / 1.4); hiss(at, 0.035 + Math.random() * 0.03, 0.2 * env, 'bandpass', 1100 + Math.random() * 2400, 1.2); }
      hiss(t, 3.6, 0.045, 'bandpass', 2600, 0.5);
    } },
    risada: { nome: 'Risadas', icone: '😂', toca(t) {
      // Várias "vozes" fazendo ha-ha-ha em alturas diferentes, por cima de um burburinho.
      for (let v = 0; v < 9; v++) {
        const base = 150 + Math.random() * 190, start = t + Math.random() * 0.5, rate = 0.15 + Math.random() * 0.06, has = 5 + Math.floor(Math.random() * 5);
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 600; f.Q.value = 2.2; const g = ctx.createGain(); g.gain.value = 0.5; f.connect(g).connect(out);
        for (let i = 0; i < has; i++) { const at = start + i * rate, fall = 1 - i / (has * 1.6); tone('sawtooth', base * (1.25 - i * 0.03), at, rate * 0.6, 0.2 * fall, base * 0.9, f); hiss(at, rate * 0.5, 0.05 * fall, 'bandpass', 1800, 1, out); }
      }
      hiss(t, 2.2, 0.03, 'bandpass', 1200, 0.4);
    } },
    tambor: { nome: 'Ba dum tss', icone: '🥁', toca(t) { tone('sine', 210, t, 0.16, 0.6, 110); hiss(t, 0.08, 0.2, 'bandpass', 1800, 1); tone('sine', 150, t + 0.2, 0.2, 0.6, 70); hiss(t + 0.2, 0.08, 0.2, 'bandpass', 1200, 1); hiss(t + 0.52, 0.9, 0.3, 'highpass', 5500); tone('square', 420, t + 0.52, 0.05, 0.05); } },
    trombone: { nome: 'Que pena', icone: '🎺', toca(t) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 3; f.connect(out);
      [[10, 0, 0.38], [9, 0.42, 0.38], [8, 0.84, 0.38], [7, 1.26, 1.1]].forEach(([n, at, dur], i) => { const o = tone('sawtooth', N(n - 12), t + at, dur, 0.3, N(n - 12 - (i === 3 ? 1.5 : 0.4)), f); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = i === 3 ? 7 : 2; l.connect(lg).connect(o.frequency); l.start(t + at); l.stop(t + at + dur); });
    } },
    suspense: { nome: 'Suspense', icone: '😱', toca(t) { [[0, 0.32], [0.38, 0.32], [0.76, 1.8]].forEach(([at, dur], i) => { const root = i === 2 ? -15 : -12; [0, 3, 7].forEach((n) => tone('sawtooth', N(root + n), t + at, dur, 0.17)); tone('sine', N(root - 12), t + at, dur, 0.4); }); hiss(t + 0.76, 1.6, 0.08, 'lowpass', 500); } },
    errou: { nome: 'Errou', icone: '❌', toca(t) { tone('square', 116, t, 0.75, 0.22); tone('sawtooth', 122, t, 0.75, 0.22); tone('square', 58, t, 0.75, 0.2); } },
    acertou: { nome: 'Acertou', icone: '✅', toca(t) { [[19, 0], [24, 0.16]].forEach(([n, at]) => { tone('sine', N(n), t + at, 1.1, 0.3); tone('sine', N(n) * 2.01, t + at, 0.5, 0.1); tone('triangle', N(n) * 3, t + at, 0.2, 0.05); }); } },
    grilos: { nome: 'Grilos', icone: '🦗', toca(t) { for (let c = 0; c < 7; c++) for (let i = 0; i < 4; i++) tone('sine', 4300 + (c % 2) * 180, t + c * 0.48 + i * 0.045, 0.03, 0.12); hiss(t, 3.4, 0.012, 'highpass', 3000); } },
    buzina: { nome: 'Buzina', icone: '📯', toca(t) { [0, 0.2, 0.4].forEach((at, i) => { const dur = i === 2 ? 0.9 : 0.14; [466, 554, 471, 349].forEach((f) => tone('sawtooth', f, t + at, dur, 0.13, f * 0.985)); }); } },
  };

  // Música de espera do intervalo: uma voltinha calma que se repete até mandar parar.
  function intervalo(on) {
    if (loop) { clearInterval(loop.timer); loop.gain.gain.setTargetAtTime(0.0001, audio().currentTime, 0.15); const old = loop.gain; setTimeout(() => old.disconnect(), 800); loop = null; }
    if (!on || T.sons.mudo()) return;
    audio();
    const gain = ctx.createGain(); gain.gain.value = 0.6; gain.connect(out);
    const chords = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 5], [-5, -1, 2, 5]];
    let bar = 0, next = ctx.currentTime + 0.1;
    const fill = () => {
      while (next < ctx.currentTime + 1.5) {
        const ch = chords[bar % 4];
        ch.forEach((n) => tone('sine', N(n), next, 1.9, 0.07, 0, gain));
        tone('triangle', N(ch[0] - 12), next, 0.5, 0.16, 0, gain); tone('triangle', N(ch[0] - 12), next + 1.0, 0.4, 0.12, 0, gain);
        [0, 0.5, 1.0, 1.5].forEach((at, i) => { tone('sine', N(ch[(i * 2 + bar) % 4] + 12), next + at + 0.25, 0.3, 0.06, 0, gain); hiss(next + at, 0.04, 0.02, 'highpass', 8000, 1, gain); });
        next += 2; bar++;
      }
    };
    fill(); loop = { gain, timer: setInterval(fill, 500) };
  }

  T.sons = {
    // desenho de cada botão, em traço (caixa de 24 × 24): o mesmo na mesa 3D e na barra do diretor
    traco: {
      vinheta: 'M4 10h16v9H4zM4 10l-.6-3.4L19 4l.7 3.6zM8.4 5.8l2.2 3.4M13.4 5l2.2 3.4', volta: 'M4 8h16v11H4zM8 4l4 4 4-4',
      aplausos: 'M7 13l5-5a1.6 1.6 0 0 1 2.3 2.3L11 13.6M9 15.5l5.6-5.6a1.6 1.6 0 0 1 2.3 2.3L13 16M11 17.8l4.3-4.2a1.6 1.6 0 0 1 2.3 2.3l-3.4 3.4a5.5 5.5 0 0 1-7.8 0 5 5 0 0 1 0-6.8L8 11M6 4v3M3 7l2.2 1.6M10 3L9 5.6',
      risada: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM7.5 13h9a4.5 4.5 0 0 1-9 0zM7.7 9.7l1.6-1.2 1.6 1.2M13.1 9.7l1.6-1.2 1.6 1.2',
      tambor: 'M4 10c0 1.7 3.6 3 8 3s8-1.3 8-3-3.6-3-8-3-8 1.3-8 3zM4 10v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6M9 8L4 3M15 8l5-5',
      trombone: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 16.5a4.5 4.5 0 0 1 8 0M9 10v.1M15 10v.1', suspense: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      errou: 'M6 6l12 12M18 6L6 18', acertou: 'M5 12.5l4.5 4.5L19 7.5', grilos: 'M19 15A8 8 0 1 1 9.5 5 6.6 6.6 0 0 0 19 15zM15.5 4H20l-4.5 5H20', buzina: 'M4 10v4h3l9 4V6L7 10zM19 9.5a4 4 0 0 1 0 5M8 14.4l1.4 4.6h2.6l-1-3.4',
    },
    lista: Object.keys(FX).map((id) => ({ id, nome: FX[id].nome, icone: FX[id].icone })),
    mudo: () => false,                                   // o app troca por "estou com o fone desligado?"
    // Modo caos: coisas quebrando, vidro, vapor, apagão e uma corneta fora de hora.
    caos(k) { if (T.sons.mudo()) return; try { const t = audio().currentTime + 0.02;
      if (k === 'quebra') { hiss(t, 0.42, 0.5, 'bandpass', 900, 0.7); tone('sine', 95, t, 0.3, 0.5, 38); hiss(t + 0.09, 0.2, 0.25, 'highpass', 4200, 1); }
      else if (k === 'vidro') { for (const d of [0, 0.05, 0.11]) { hiss(t + d, 0.14, 0.3, 'highpass', 5200, 2); tone('triangle', 2400 + d * 9000, t + d, 0.12, 0.12); } }
      else if (k === 'vapor') hiss(t, 3.6, 0.2, 'highpass', 3000, 0.6);
      else if (k === 'apagao') tone('sawtooth', 220, t, 0.7, 0.22, 40);
      else if (k === 'corneta') { tone('sawtooth', 392, t, 0.16, 0.2); tone('sawtooth', 523, t + 0.16, 0.16, 0.2); tone('sawtooth', 659, t + 0.32, 0.4, 0.22); }
    } catch (_) { /* som não é essencial */ } },
    toca(id) { const fx = FX[id]; if (!fx || T.sons.mudo()) return; try { fx.toca(audio().currentTime + 0.03); } catch (_) { /* som não é essencial */ } },
    intervalo, carrega,
    // Sinais do debate: o gongo de cada vez e o tique dos últimos segundos.
    sinal(k) { if (T.sons.mudo()) return; try { const t = audio().currentTime + 0.03; if (k === 'tique') tone('square', 1040, t, 0.06, 0.16); else for (const at of [0, 0.3]) { tone('sine', 1318, t + at, 1.3, 0.42); tone('sine', 1976, t + at, 0.8, 0.2); tone('triangle', 659, t + at, 0.5, 0.2); } } catch (_) { /* som não é essencial */ } },
    // A plateia do programa: os mesmos sons, bem mais baixos e ao fundo.
    plateia(k) { const fx = FX[k === 'riso' ? 'risada' : 'aplausos']; if (T.sons.mudo()) return; try { const t = audio().currentTime + 0.05, real = out, g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200; g.gain.value = k === 'riso' ? 0.34 : 0.26; g.connect(f).connect(real); out = g; try { fx.toca(t); } finally { out = real; } } catch (_) { /* som não é essencial */ } },
    // A abertura inteira (11 s). Devolve false quando só há a versão sintetizada.
    abre() { if (T.sons.mudo()) return !!(faixas.vinheta && faixas.vinheta.duration); try { if (gravada('vinheta', audio().currentTime + 0.03)) return true; T.sons.toca('vinheta'); } catch (_) { /* som não é essencial */ } return false; },
    // Uma sílaba de mentira (para os bonecos de ensaio): um "blá" curto, na altura de voz pedida.
    fala(pitch) {
      if (T.sons.mudo()) return;
      try { const t = audio().currentTime + 0.01, f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600 + Math.random() * 900; f.Q.value = 3; const g = ctx.createGain(); g.gain.value = 0.55; f.connect(g).connect(out);
        tone('sawtooth', pitch * (0.92 + Math.random() * 0.2), t, 0.09 + Math.random() * 0.05, 0.16, pitch * 0.86, f); setTimeout(() => g.disconnect(), 400); } catch (_) { /* som não é essencial */ }
    },
  };
})();
