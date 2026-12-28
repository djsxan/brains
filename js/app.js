// Interface do Brains.
(function () {
  const T = window.Telepatia;
  const $ = (id) => document.getElementById(id);
  const all = (sel) => Array.from(document.querySelectorAll(sel));
  const native = window.TelepatiaNative || null; // presente só no app Android

  const DEFAULTS = {
    name: '', room: '', rooms: [],
    mic: null, out: null, cam: null,
    inGain: 100, outVol: 100, channel: 'mix',
    mode: 'voice', threshold: -50, pttKey: 'Space', androidOut: '', androidMic: '',
    echo: true, noise: true, agc: true,
    quality: '720', mirror: true, avatar: '', miniChat: false, camPos: { x: 0.02, y: 0.04 }, screenQuality: '1080', phoneTuned: false,
    turn: { url: '', user: '', pass: '' },
    volumes: {}, musicVol: 40, youtubeKey: '', buffer: 200, antiFeedback: true,
  };

  let cfg = Object.assign({}, DEFAULTS);
  try { Object.assign(cfg, JSON.parse(localStorage.getItem('brains') || '{}')); } catch (_) { /* sem armazenamento */ }
  const save = () => { try { localStorage.setItem('brains', JSON.stringify(cfg)); } catch (_) { /* sem armazenamento */ } };

  const isPhone = /Android|iPhone|iPad|iPod/.test(navigator.userAgent);
  // No celular começa com vídeo leve (dá para aumentar nas configurações).
  if (isPhone && !cfg.phoneTuned) {
    cfg.phoneTuned = true;
    cfg.quality = '360';
    cfg.screenQuality = '720';
    save();
  }

  // A transmissão passou a sair a 30 quadros por segundo. Só muda quem estava no padrão antigo (1080p a 15), uma vez.
  if (!isPhone && !cfg.tela30) { cfg.tela30 = true; if (cfg.screenQuality === '1080') cfg.screenQuality = '1080f'; save(); }

  const mic = new T.Microphone();
  let devices = { mics: [], speakers: [], cameras: [] };
  let room = null;
  let joining = false;
  let muted = false;
  let deaf = false;
  let speaking = false;
  let pttDown = false;
  // Um servidor só, com várias chamadas. Estar online é diferente de estar numa chamada.
  const SERVER = (window.TELEPATIA_CONFIG && window.TELEPATIA_CONFIG.server) || 'brains-principal';
  const CALLS = (window.TELEPATIA_CONFIG && window.TELEPATIA_CONFIG.calls) || [{ id: 'geral', name: 'Geral' }];
  const callCode = (id) => SERVER + '-' + id;
  const callOf = (code) => CALLS.find((c) => callCode(c.id) === code);
  let online = false;
  let presence = null;
  let camStream = null;
  let camTrack = null;   // o que os amigos veem: a câmera ou o personagem
  let camBusy = false;
  let screenShare = null;    // { stream, stop }
  let screenBusy = false;
  let appShare = null;      // som de outro programa que estou transmitindo
  let appBusy = false;
  let previewStream = null;
  let focusedTile = null;
  let capturingKey = false;
  let wakeLock = null;
  let resumeId = '';       // sessão anterior, quando a página reiniciou para atualizar
  let resumeStart = 0;     // desde quando a sala estava em chamada
  const audios = new Map();   // id do participante -> <audio>
  const tiles = new Map();    // id -> elemento do quadro
  const watching = new Set(); // participantes cuja transmissão de tela eu abri
  const rows = new Map();     // id -> linha na lista

  // ---------- utilidades ----------
  let toastTimer;
  function toast(text, time = 3500) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), time);
  }

  function explain(err, what) {
    if (err.name === 'NotAllowedError') return `Permissão negada para ${what}. Libere no cadeado ao lado do endereço e tente de novo.`;
    if (err.name === 'NotFoundError') return `Nenhum aparelho encontrado para ${what}.`;
    if (err.name === 'NotReadableError') return `Não consegui abrir ${what}. Feche outros programas que estejam usando (Discord, OBS, etc.).`;
    return `Erro ao abrir ${what}: ${err.message || err.name}`;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function newCode() {
    const words = ['gato', 'panda', 'pizza', 'praia', 'cafe', 'lua', 'sol', 'pipa', 'coruja', 'lobo', 'manga', 'coco', 'sofa', 'violao', 'nuvem', 'mapa'];
    const rnd = crypto.getRandomValues(new Uint32Array(3));
    // 14 letras sorteadas (70 bits): o código é a senha da sala
    const tail = Array.from(crypto.getRandomValues(new Uint8Array(14)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
    return `${words[rnd[0] % words.length]}-${words[rnd[1] % words.length]}-${tail}`;
  }

  const cleanCode = (text) => {
    const found = /[#?&]sala=([^&]+)/.exec(text);
    const raw = found ? decodeURIComponent(found[1]) : text;
    return raw.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 60);
  };

  // Foto da conta Google, ou a inicial do nome.
  function paintAvatar(node, name, photo) {
    const url = T.login.safePhoto(photo);
    const key = url || Array.from(name || '?')[0];
    if (node.dataset.key === key) return;
    node.dataset.key = key;
    if (!url) { node.textContent = key; return; }
    const img = el('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => { node.textContent = Array.from(name || '?')[0]; };
    img.src = url;
    node.replaceChildren(img);
  }

  const myPhoto = () => (T.login.enabled && T.login.profile ? T.login.profile.photo : '');

  function renderAccount() {
    const user = T.login.profile;
    $('account').hidden = !T.login.enabled;
    $('google-in').hidden = !!user;
    $('account-user').hidden = !user;
    if (!user) return;
    paintAvatar($('account-photo'), user.name, user.photo);
    $('account-name').textContent = user.name;
    $('account-email').textContent = user.email;
  }

  // ---------- dispositivos ----------
  function fillSelect(select, list, saved, kind) {
    const chosen = T.resolveDevice(list, saved);
    select.replaceChildren();
    select.add(new Option('Padrão do sistema', ''));
    list.forEach((d, i) => select.add(new Option(d.label || `${kind} ${i + 1}`, d.deviceId)));
    if (saved && saved.id && !chosen) {
      select.add(new Option(`${saved.label || kind} (desconectado)`, saved.id));
      select.value = saved.id;
    } else {
      select.value = chosen;
    }
  }

  async function refreshDevices() {
    devices = await T.listDevices();
    fillSelect($('sel-mic'), devices.mics, cfg.mic, 'Microfone');
    fillSelect($('sel-out'), devices.speakers, cfg.out, 'Saída');
    fillSelect($('sel-cam'), devices.cameras, cfg.cam, 'Câmera');
    if (native) return fillNativeOutputs();
    $('sel-out').disabled = !T.sinkSupported;
    $('out-note').textContent = !T.sinkSupported
      ? 'Este navegador não deixa escolher a saída: use as opções de som do aparelho.'
      : (devices.speakers.length ? '' : 'Neste aparelho a saída segue o que o sistema estiver usando.');
  }

  // ---------- aparelhos no app Android ----------
  // Versões novas do app listam microfones e saídas separadamente.
  const separate = !!(native && native.startAudio);

  function nativeDevices() {
    try {
      if (separate) return JSON.parse(native.deviceList());
      return { inputs: [], outputs: JSON.parse(native.audioDevices()) };
    } catch (_) {
      return { inputs: [], outputs: [] };
    }
  }

  function fillNativeSelect(select, list, saved) {
    select.replaceChildren(new Option('Automático', ''));
    list.forEach((d) => select.add(new Option(d.name, d.name)));
    if (saved && !list.some((d) => d.name === saved)) select.add(new Option(`${saved} (desconectado)`, saved));
    select.value = saved;
    select.disabled = false;
  }

  function fillNativeOutputs() {
    const list = nativeDevices();
    fillNativeSelect($('sel-out'), list.outputs, cfg.androidOut);
    if (separate) fillNativeSelect($('sel-mic'), list.inputs, cfg.androidMic);
    showRoute();
  }

  // Mostra o que o Android está usando de verdade.
  function showRoute() {
    if (!native) return;
    let text = separate
      ? 'Você pode escolher microfone e saída separados, por exemplo microfone OTG com viva-voz.'
      : 'Atualize o aplicativo para escolher microfone e saída separadamente.';
    if (mic.native) {
      const route = JSON.parse(native.audioRoute());
      text = `Em uso agora: ${route.input || '…'} → ${route.output || '…'}. Com viva-voz, se houver eco, baixe o volume ou afaste o microfone.`;
    }
    $('out-note').textContent = text;
  }

  // null = caminho comum do navegador; senão o aplicativo grava e toca o som.
  function nativeChoice() {
    if (!separate || (!cfg.androidMic && !cfg.androidOut)) return null;
    const list = nativeDevices();
    const id = (items, name) => { const d = items.find((x) => x.name === name); return d ? d.id : -1; };
    return { input: id(list.inputs, cfg.androidMic), output: id(list.outputs, cfg.androidOut) };
  }

  // Apps antigos: só dá para trocar o par pelo modo de chamada.
  function applyNativeOutput() {
    if (!native || separate) return;
    const found = nativeDevices().outputs.find((d) => d.name === cfg.androidOut);
    if (found) native.setAudioDevice(found.id);
  }
  const micId = () => T.resolveDevice(devices.mics, cfg.mic);
  const outId = () => T.resolveDevice(devices.speakers, cfg.out);
  const camId = () => T.resolveDevice(devices.cameras, cfg.cam);

  let openedMic = null; // id pedido na última abertura

  // Entradas que gravam o som do próprio computador: o jogo ou a música iriam junto com a voz.
  const PC_SOUND = /stereo ?mix|mixagem est[eé]reo|mistura est[eé]reo|what u hear|o que voc[eê] ouve|wave ?out|loopback|voicemeeter|vb-audio|cable output|monitor of/i;
  let warnedMic = '';
  function warnPcSound(label) {
    const bad = PC_SOUND.test(label || '');
    const text = bad ? `Atenção: "${label}" pode mandar o som do computador (jogo, música) junto com a sua voz. Escolha o seu microfone.` : '';
    $('mic-warning').textContent = text;
    if (bad && warnedMic !== label) toast(text, 9000);
    warnedMic = bad ? label : '';
  }

  async function openMic() {
    await refreshDevices();
    const chosen = nativeChoice();
    if (chosen && mic.native === undefined) mic.native = null;
    const wanted = chosen ? `android:${chosen.input}:${chosen.output}` : micId();
    if (chosen) {
      // Garante a permissão de microfone antes de o aplicativo gravar.
      if (!mic.permitted) stopStream(await navigator.mediaDevices.getUserMedia({ audio: true }));
      mic.permitted = true;
    }
    await mic.open({ deviceId: chosen ? '' : wanted, native: chosen, echo: cfg.echo, noise: cfg.noise, agc: cfg.agc });    openedMic = wanted;
    if (room) render(); // refaz o caminho das vozes
    setTimeout(showRoute, 800);
    await refreshDevices(); // agora o navegador mostra os nomes
    warnPcSound(chosen ? '' : mic.label);
    setTimeout(applyNativeOutput, 700);
    $('channel-note').textContent = chosen ? 'Neste modo a entrada é de 1 canal.' : mic.channels > 1
      ? 'Entrada com 2 canais detectada.'
      : 'A entrada atual está em 1 canal. Para separar os canais, desligue o tratamento de voz.';
  }

  function applyMicConfig() {
    mic.configure({
      gain: cfg.inGain / 100,
      channel: cfg.channel,
      mode: cfg.mode,
      threshold: cfg.threshold,
      muted: muted || deaf,
      ptt: pttDown,
      antiFeedback: cfg.antiFeedback,
    });
  }

  mic.onLevel = (data) => {
    if (!$('settings').hidden) {
      const pct = Math.max(0, Math.min(100, ((data.level + 80) / 70) * 100));
      $('meter-fill').style.width = pct + '%';
      $('meter-fill').classList.toggle('open', data.open);
    }
    if (data.speaking !== speaking) {
      speaking = data.speaking;
      if (room) {
        room.setState({ speaking });
        paintSpeaking('me', speaking);
        if (presence) presence.speak(speaking);
      }
      $('me-avatar').classList.toggle('speaking', speaking && !!room);
    }
  };

  // Frequências que o anti-microfonia está abaixando.
  let notchCount = 0;
  mic.onNotches = (list) => {
    if (list.length !== notchCount) T.log('antimicrofonia', 'frequências abaixadas', list.map((n) => n.freq));
    const hz = (f) => (f >= 1000 ? `${(f / 1000).toFixed(2).replace('.', ',')} kHz` : `${f} Hz`);
    const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (list.length > notchCount) toast(`Microfonia detectada em ${hz(list[list.length - 1].freq)}: abaixei essa frequência por 5 minutos.`);
    notchCount = list.length;
    $('notch-list').textContent = list.length
      ? 'Abaixando agora: ' + list.map((n) => `${hz(n.freq)} (${n.left ? 'volta em ' + time(n.left) : 'voltando'})`).join(' · ')
      : 'Nenhuma frequência abaixada.';
    $('notch-release').hidden = !list.length;
  };

  mic.onEnded = () => {
    toast('O microfone foi desconectado. Trocando para outro…');
    openMic().catch((err) => toast(explain(err, 'o microfone')));
  };

  navigator.mediaDevices && navigator.mediaDevices.addEventListener('devicechange', async () => {
    await refreshDevices();
    audios.forEach((a) => T.setSink(a, outId()));
    if (mic.monitor) T.setSink(mic.monitor, outId());
    // O aparelho escolhido voltou (ou sumiu): reabre no certo.
    if ((room || !$('settings').hidden) && (!mic.raw || micId() !== openedMic)) {
      openMic().catch((err) => toast(explain(err, 'o microfone')));
    }
  });

  // ---------- câmera ----------
  function stopStream(stream) {
    if (stream) stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  }

  async function startCamera() {
    const stream = await T.openCamera(camId(), cfg.quality);
    if (!room) { stopStream(stream); return; }
    stopStream(camStream);
    camStream = stream;
    const raw = stream.getVideoTracks()[0];
    // A câmera fica só neste aparelho: ela mede o rosto e move a cabeça no pote. Nenhum vídeo é enviado.
    raw.onended = () => { toast('A câmera foi desconectada.'); stopCamera(); };
    try {
      if (!T.cena) throw new Error('cena ainda carregando');
      await T.cena.watch(stream);
      if (!room || camStream !== stream) { T.cena.unwatch(); return; }
    } catch (err) {
      T.log('cena', 'câmera falhou: ' + (err && err.message));
      toast('Não consegui usar a câmera para mover a cabeça.');
      return stopCamera();
    }
    T.log('camera', 'ligada (só mede o rosto): ' + raw.label);
    await refreshDevices();
    render();
  }

  // Anota quando a câmera fica um tempo sem entregar quadros.
  function watchFrames(track) {
    const video = el('video');
    video.muted = true;
    video.srcObject = new MediaStream([track]);
    video.play().catch(() => {});
    if (!video.requestVideoFrameCallback) return;
    let previous = 0;
    const frame = (now) => {
      if (track.readyState !== 'live') { video.srcObject = null; return; }
      if (previous && now - previous > 700 && !document.hidden) T.log('camera', `${Math.round(now - previous)} ms sem quadros`);
      previous = now;
      video.requestVideoFrameCallback(frame);
    };
    video.requestVideoFrameCallback(frame);
  }

  function stopCamera() {
    stopStream(camStream);
    camStream = null;
    camTrack = null;
    if (T.cena) T.cena.unwatch();
    if (room) {
      room.setVideoTrack(null);
      room.setState({ cam: false });
    }
    render();
  }

  async function toggleCamera() {
    if (!room || camBusy) return;
    camBusy = true;
    try {
      if (camStream) stopCamera();
      else await startCamera();
    } catch (err) {
      toast(explain(err, 'a câmera'));
    } finally {
      camBusy = false;
    }
  }

  async function startPreview() {
    stopPreview();
    // Em chamada, reaproveita a câmera ligada: abrir outra vez congela o vídeo no iPhone.
    const stream = camStream ? camStream.clone() : await T.openCamera(camId(), cfg.quality);
    if ($('settings').hidden) { stopStream(stream); return; }
    previewStream = stream;
    $('preview').srcObject = stream;
    $('preview-box').classList.add('live');
    const s = stream.getVideoTracks()[0].getSettings();
    $('test-cam').textContent = `Parar prévia (${s.width}×${s.height})`;
    await refreshDevices();
  }

  function stopPreview() {
    stopStream(previewStream);
    previewStream = null;
    $('preview').srcObject = null;
    $('preview-box').classList.remove('live');
    $('test-cam').textContent = 'Ver prévia da câmera';
  }

  // ---------- compartilhar tela ----------
  const canShare = () => !!((native && native.startScreen)
    || (!native && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && !/Android|iPhone|iPad/.test(navigator.userAgent)));

  // No app Android a tela chega como imagens, desenhadas em um quadro que vira vídeo.
  function nativeScreen() {
    return new Promise((resolve, reject) => {
      const canvas = el('canvas');
      const draw = canvas.getContext('2d');
      let stream = null;
      let busy = false;
      let repeat = null;
      const push = () => { const t = stream && stream.getVideoTracks()[0]; if (t && t.requestFrame) t.requestFrame(); };
      const stop = () => {
        clearInterval(repeat);
        window.__tpScreen = null;
        window.__tpScreenEnd = null;
        native.stopScreen();
      };
      window.__tpScreenEnd = () => {
        if (!stream) { window.__tpScreen = null; reject(Object.assign(new Error('cancelado'), { name: 'AbortError' })); return; }
        stopScreen();
      };
      window.__tpScreen = async (base64) => {
        if (busy) return; // descarta se o anterior ainda não foi desenhado
        busy = true;
        try {
          const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
          if (canvas.width !== image.width || canvas.height !== image.height) {
            canvas.width = image.width;
            canvas.height = image.height;
          }
          draw.drawImage(image, 0, 0);
          image.close();
          if (!stream) {
            stream = canvas.captureStream(0);
            repeat = setInterval(() => { draw.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1); push(); }, 1000);
            resolve({ stream, stop });
          }
          push();
        } catch (err) {
          console.warn('quadro da tela', err);
        } finally {
          busy = false;
        }
      };
      native.startScreen();
    });
  }

  const screenPreset = () => T.quality.SCREEN_PRESETS[cfg.screenQuality] || T.quality.SCREEN_PRESETS['1080'];

  function changeScreenQuality() {
    const preset = screenPreset();
    if (room) room.setScreenPreset(cfg.screenQuality);
    if (native && native.setScreenQuality) native.setScreenQuality(Math.round(Math.min(preset.height, 1080) * 16 / 9), Math.min(preset.fps, 12));
    const track = screenShare && !native && screenShare.stream.getVideoTracks()[0];
    if (track) track.applyConstraints({ frameRate: { max: preset.fps }, height: { max: preset.height } }).then(() => room && room.setScreenPreset(cfg.screenQuality)).catch(() => {});
  }

  async function browserScreen() {
    const preset = screenPreset();
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: preset.fps, max: preset.fps }, height: { max: preset.height } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    // Programa de Windows: o som vem só do programa escolhido, não do computador inteiro.
    let sound = null;
    try {
      sound = await T.appAudio.screenSound();
    } catch (err) {
      toast('Compartilhando sem som: ' + (err.message || err));
    }
    // Só troca o som quando o programa novo sabe pegar o som da janela; senão mantém o que veio.
    if (window.desktopApp && window.desktopApp.screenSound) {
      stream.getAudioTracks().forEach((t) => { t.stop(); stream.removeTrack(t); });
      if (sound) stream.addTrack(sound.track);
    }
    return { stream, stop() { if (sound) sound.stop(); } };
  }

  async function startScreen() {
    changeScreenQuality();
    const share = native ? await nativeScreen() : await browserScreen();
    const video = share.stream.getVideoTracks()[0];
    if (!room) { share.stop(); stopStream(share.stream); return; }
    screenShare = share;
    video.contentHint = screenPreset().fps >= 30 ? 'motion' : 'detail';      // 30 quadros: movimento fluido; 15: texto nítido
    video.onended = () => stopScreen(); // botão "parar" do próprio sistema
    room.setScreenTracks(video, share.stream.getAudioTracks()[0] || null);
    room.setState({ screen: true });
    render();
  }

  function stopScreen() {
    if (!screenShare) return;
    const share = screenShare;
    screenShare = null;
    share.stop();
    stopStream(share.stream);
    if (room) {
      room.setScreenTracks(null, null);
      room.setState({ screen: false });
    }
    render();
  }

  async function toggleScreen() {
    if (!room || screenBusy) return;
    if (screenShare) return stopScreen();
    screenBusy = true;
    try {
      await startScreen();
    } catch (err) {
      if (err.name === 'NotSupportedError') toast('Para compartilhar a tela, instale a versão nova do programa.');
      else if (err.name !== 'NotAllowedError' && err.name !== 'AbortError') toast('Não consegui compartilhar a tela: ' + (err.message || err.name));
    } finally {
      screenBusy = false;
    }
  }

  // ---------- música: som de outro programa ----------
  const MUSIC = '~musica';
  const musicKey = (name) => '♪' + name;

  function stopAppAudio() {
    if (!appShare) return;
    const share = appShare;
    appShare = null;
    clearInterval(share.watch);
    share.stop();
    if (room) {
      room.setAppTrack(null);
      room.setState({ app: false });
    }
    render();
  }

  async function toggleAppAudio() {
    if (!room || appBusy) return;
    if (appShare) return stopAppAudio();
    appBusy = true;
    try {
      const share = await T.appAudio.start((reason) => {
        stopAppAudio();
        toast(reason ? 'A transmissão do som parou: ' + reason : 'A transmissão do som parou.');
      });
      if (!share) return;
      if (!room) return share.stop();
      appShare = share;
      share.track.contentHint = 'music';
      room.setAppTrack(share.track);
      room.setState({ app: true });
      toast('Transmitindo o som. Seus amigos veem o participante "Música".');
      // Alguns programas não deixam o celular capturar o som.
      let silent = 0;
      share.watch = setInterval(() => {
        if (!share.level) return;
        silent = share.level() > 30 ? 0 : silent + 1;
        if (silent === 5) {
          toast(native ? 'Nenhum som captado. Se a música está tocando, esse app não permite captura (comum no Spotify).'
            : 'Nenhum som captado ainda. Dê play no programa escolhido.');
        }
      }, 2000);
      render();
    } catch (err) {
      if (err.name !== 'NotAllowedError' && err.name !== 'AbortError') toast('Não consegui transmitir o som: ' + (err.message || err.name));
    } finally {
      appBusy = false;
    }
  }

  // A "Música" aparece como um participante, com volume separado em cada aparelho.
  function paintMusic(key, owner, mine) {
    let row = rows.get(key);
    if (!row) {
      row = el('li', 'music-member');
      const top = el('div', 'member-row');
      const avatar = el('div', 'avatar', '🎵');
      top.append(avatar, el('span', 'member-name'));
      row.appendChild(top);
      if (mine) {
        const stop = el('button', 'link replay', '■ parar de transmitir');
        stop.type = 'button';
        stop.addEventListener('click', stopAppAudio);
        row.appendChild(stop);
      } else {
        const label = el('div', 'member-volume');
        const range = el('input');
        range.type = 'range';
        range.min = 0;
        range.max = 100;
        range.setAttribute('aria-label', 'Volume da música');
        range.value = volumeOf(musicKey(owner));
        range.addEventListener('input', () => {
          cfg.volumes[musicKey(range.dataset.owner)] = Number(range.value);
          save();
          if (room) room.peers.forEach(applyVolume);
          range.nextSibling.textContent = range.value + '%';
        });
        label.append(range, el('span', null, range.value + '%'));
        row.appendChild(label);
      }
      rows.set(key, row);
      $('members').appendChild(row);
    }
    const range = row.querySelector('input[type=range]');
    if (range) range.dataset.owner = owner;
    row.querySelector('.member-name').textContent = mine ? 'Música (você)' : `Música (${owner})`;
  }

  // ---------- sala ----------
  // Aceita um ou vários endereços, separados por vírgula ou espaço.
  function iceServers() {
    const t = cfg.turn;
    return t.url.split(/[\s,;]+/).filter((u) => /^turns?:/.test(u)).slice(0, 4)
      .map((urls) => ({ urls, username: t.user.trim(), credential: t.pass.trim() }));
  }

  async function join(code, name) {
    if (room || joining) return;
    joining = true;
    $('lobby-error').textContent = '';
    try {
      if (!window.isSecureContext) throw new Error('Abra pelo endereço https.');
      try {
        await openMic();
      } catch (err) {
        $('lobby-error').textContent = explain(err, 'o microfone') + ' Você entrou só para ouvir.';
        toast('Entrando sem microfone.');
      }
      applyMicConfig();
      cfg.name = name;
      cfg.room = code;
      cfg.rooms = [code, ...cfg.rooms.filter((r) => r !== code)].slice(0, 8);
      save();

      if (!resumeId) resumeId = '';
      const chat = T.chatUi.start(code, { onPeer: (id) => T.music.hello(id), onOther: (id, data) => {
        if (data.t === 'music') T.music.receive(data);
      } });
      room = new T.Room(code, {
        name,
        iceServers: iceServers(),
        previous: resumeId,
        mobile: isPhone,
        screenPreset: cfg.screenQuality,
        bitrate: T.QUALITY[cfg.quality].bitrate,
        events: {
          onPeers: renderSoon,
          onState: renderSoon,
          onFx: showFx,
          onChannels: (peer) => chat.attach(peer.id, peer.chat, peer.files),
          onGone: (id) => chat.detach(id),
          onVoice: (peer, data, seq) => { if (T.fallback.receive(peer.id, data, seq)) renderSoon(); },
          onStatus: (text, ok) => {
            $('status-text').textContent = text;
            $('status').classList.toggle('ok', ok);
          },
        },
      });
      resumeId = '';
      room.tableStart = resumeStart || Date.now();
      resumeStart = 0;
      room.audioTrack = mic.track;
      room.buffer = cfg.buffer;
      room.setState({ muted: muted || deaf, deaf, photo: myPhoto(), camPos: cfg.camPos, head: cfg.avatar || 'capita', dubla: dublando, desde: Date.now() });
      history.replaceState(null, '', '#sala=' + encodeURIComponent(code));
      showCall(true);
      T.log('sala', 'entrou', { camera: cfg.quality, modo: cfg.mode, eco: cfg.echo, ruido: cfg.noise, ganho: cfg.agc, antimicrofonia: cfg.antiFeedback });
      await room.join();
      try { wakeLock = await navigator.wakeLock.request('screen'); } catch (_) { /* opcional */ }
    } catch (err) {
      $('lobby-error').textContent = err.message || String(err);
      if (online) toast(err.message || String(err));
      leave();
    } finally {
      joining = false;
    }
  }

  function leave() {
    if (room) T.log('sala', 'saiu');
    exitTheater();
    stopScreen();
    stopAppAudio();
    T.chatUi.stop();
    T.music.reset();
    T.fallback.reset();
    if (room) room.leave();
    room = null;
    stopStream(camStream);
    camStream = null;
    camTrack = null;
    if (T.cena) T.cena.unwatch();
    if ($('settings').hidden) mic.close();
    audios.forEach((a, id) => { a.srcObject = null; mic.dropVoice(id); });
    audios.clear();
    tiles.clear();
    watching.clear(); dispensadas.clear();
    rows.clear();
    $('grid').replaceChildren();
    $('members').replaceChildren();
    focusedTile = null;
    speaking = false;
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
    history.replaceState(null, '', location.pathname + location.search);
    if (presence) { presence.speak(false); presence.set({ call: '' }); }
    showApply({ v: 0, on: false, brk: 0 }, false);
    showCall(false);
  }

  // ---------- servidor: quem está online e em qual chamada ----------
  let serverTimer = 0;
  const renderServerSoon = () => { clearTimeout(serverTimer); serverTimer = setTimeout(renderServer, 80); };
  function chip(p) {
    const li = el('li', 'who-chip');
    const av = el('span', 'avatar');
    if (WHO.some((w) => w[0] && w[0] === baseOf(p.avatar))) { const img = el('img'); img.src = fotoDe(baseOf(p.avatar)); img.alt = ''; av.append(img); }
    else paintAvatar(av, p.name, '');
    li.append(av, el('span', '', p.name + (p.me ? ' (você)' : '')));
    return li;
  }
  function renderServer() {
    if (!online || !presence) return;
    const people = presence.list();
    const mine = room ? cfg.room : '';
    $('home-calls').replaceChildren(...CALLS.map((c) => {
      const inside = people.filter((p) => p.call === c.id);
      const card = el('article', 'call-card');
      const head = el('div', 'call-head');
      head.append(el('strong', '', c.name), el('small', 'muted-text', inside.length ? inside.length + (inside.length > 1 ? ' pessoas' : ' pessoa') : 'vazia'));
      const list = el('ul', 'who-list'); list.append(...inside.map(chip));
      const go = el('button', 'btn primary', 'Entrar'); go.type = 'button';
      go.addEventListener('click', () => enterCall(c.id));
      card.append(head, list, go);
      return card;
    }));
    const free = people.filter((p) => !CALLS.some((c) => c.id === p.call));
    $('home-online').replaceChildren(...free.map(chip));
    $('server-calls').replaceChildren(...CALLS.map((c) => {
      const inside = people.filter((p) => p.call === c.id);
      const box = el('div', 'server-call');
      const b = el('button', 'channel-btn' + (mine === callCode(c.id) ? ' active' : ''), '🔊 ' + c.name + (inside.length ? ' · ' + inside.length : ''));
      b.type = 'button';
      b.addEventListener('click', () => enterCall(c.id));
      const list = el('ul', 'who-list small'); list.append(...inside.map(chip));
      box.append(b, list);
      return box;
    }));
  }
  function enterCall(id) {
    const code = callCode(id);
    if (joining || (room && cfg.room === code)) return;
    mic.unlock();
    if (room) leave();
    presence.set({ call: id });
    join(code, cfg.name);
  }
  // A presença fica ligada desde que o site abre, só escutando: é ela que mostra a chamada ao fundo na entrada.
  function watchServer() {
    if (presence) return;
    presence = new T.Presence(SERVER, () => { renderServerSoon(); if (!room) sceneSync(); });
    presence.start({ name: cfg.name || '', avatar: cfg.avatar || 'capita', call: '' }, true).catch(() => {});
  }
  function goOnline(name) {
    if (online) return;
    cfg.name = name; save();
    online = true;
    watchServer();
    presence.announce({ name, avatar: cfg.avatar || 'capita', call: '' });
    showCall(false);
  }
  function goOffline() {
    if (room) leave();
    if (presence) presence.hush();
    online = false;
    showCall(false);
  }

  function showCall(inCall, keepNative) {
    $('app').classList.toggle('in-call', inCall);
    $('lobby').hidden = inCall || online;
    $('home').hidden = inCall || !online;
    $('status').hidden = !inCall;
    $('copy-link').hidden = true;
    $('side-empty').hidden = inCall || online;
    $('server-box').hidden = !online;
    $('voice-channel').hidden = !inCall;
    const here = inCall && callOf(cfg.room);
    $('side-title').textContent = here ? here.name : 'Brains';
    renderServer();
    renderRail();
    render();
    layout();
    T.music.render();
    if (native && !keepNative) {
      native.setInCall(inCall);
      if (inCall) setTimeout(applyNativeOutput, 700);
    }
  }

  const volumeOf = (key) => (cfg.volumes[key] == null ? 100 : cfg.volumes[key]);
  const volumeFor = (peer) => volumeOf(peer.name);

  const SCREEN = '~tela';
  const screenKey = (name) => '🖥' + name; // volume da janela transmitida, separado da voz

  function applyVolume(peer) {
    [[peer.id, peer.name], [peer.id + SCREEN, screenKey(peer.name)], [peer.id + MUSIC, musicKey(peer.name)]].forEach(([key, who]) => {
      const audio = audios.get(key);
      if (!audio) return;
      const volume = Math.max(0, Math.min(1, (cfg.outVol / 100) * (volumeOf(who) / 100)));
      audio.volume = volume;
      // Quando o aplicativo Android toca o som, o elemento fica mudo (só mantém a voz chegando).
      audio.muted = deaf || !!mic.native;
      if (mic.native) mic.voice(key, audio.srcObject.getAudioTracks()[0], deaf ? 0 : volume);
    });
  }
  // Cria o tocador de uma voz, ou troca a faixa quando a ligação é refeita.
  function playTrack(key, track) {
    if (!track) return;
    let audio = audios.get(key);
    if (audio && audio.srcObject.getAudioTracks()[0] === track) {
      if (audio.paused) audio.play().catch(() => {});
      return;
    }
    mic.dropVoice(key);
    if (!audio) {
      audio = new Audio();
      audio.autoplay = true;
      audios.set(key, audio);
    }
    audio.srcObject = new MediaStream([track]);
    T.setSink(audio, outId()).then(() => audio.play()).catch(() => toast('Clique na página para liberar o som.'));
  }

  function syncAudio(peer) {
    playTrack(peer.id, room.voiceOf(peer).track);
    const key = peer.id + SCREEN;
    if (peer.state.screen && watching.has(peer.id)) playTrack(key, peer.screenAudio);
    else if (audios.has(key)) { audios.get(key).srcObject = null; audios.delete(key); mic.dropVoice(key); }
    if (peer.state.app && peer.connection === 'connected') playTrack(peer.id + MUSIC, peer.app);
    applyVolume(peer);
  }
  // A transmissão de um amigo abre sozinha. Quem não quiser ver fecha, e ela fica fechada até a próxima.
  const dispensadas = new Set();
  function setWatching(peerId, on) {
    if (on) { watching.add(peerId); dispensadas.delete(peerId); focusedTile = peerId + SCREEN; }
    else {
      dispensadas.add(peerId);
      watching.delete(peerId);
      if (focusedTile === peerId + SCREEN) focusedTile = null;
      if (solo === peerId + SCREEN) solo = null;
    }
    render();
  }

  function watchButton(tile, peerId, open) {
    let button = tile.querySelector('.watch');
    if (!button) {
      button = el('button', 'watch');
      button.type = 'button';
      button.addEventListener('click', (e) => { e.stopPropagation(); setWatching(peerId, !watching.has(peerId)); });
      button.addEventListener('dblclick', (e) => e.stopPropagation());
      tile.appendChild(button);
    }
    button.textContent = open ? '✕ Parar de assistir' : '▶ Assistir transmissão';
  }

  function paintScreen(id, name, track, mine) {
    let tile = tiles.get(id);
    if (!tile) {
      tile = makeTile(id);
      tile.classList.add('screen');
      if (mine) tile.classList.add('me');
    }
    const peerId = id.slice(0, -SCREEN.length);
    const open = mine || watching.has(peerId);
    tile.classList.toggle('has-video', open);
    tile.classList.toggle('closed', !open);
    if (!mine) watchButton(tile, peerId, open);
    const video = tile.querySelector('video');
    const current = video.srcObject && video.srcObject.getVideoTracks()[0];
    if (!open) video.srcObject = null;
    else {
      if (current !== track) video.srcObject = new MediaStream([track]);
      if (video.paused) video.play().catch(() => {});
    }
    tile.classList.toggle('big', focusedTile === id);
    if (!mine) {
      let box = tile.querySelector('.screen-vol');
      if (!box) {
        box = el('label', 'screen-vol');
        const range = el('input');
        range.type = 'range';
        range.min = 0;
        range.max = 100;
        range.setAttribute('aria-label', 'Volume do som da janela transmitida');
        const percent = el('span');
        range.addEventListener('input', () => {
          cfg.volumes[screenKey(box.dataset.owner)] = Number(range.value);
          percent.textContent = range.value + '%';
          save();
          if (room) room.peers.forEach(applyVolume);
        });
        box.append(el('span', null, '🔊'), range, percent);
        ['click', 'dblclick', 'pointerdown'].forEach((n) => box.addEventListener(n, (e) => e.stopPropagation()));
        tile.appendChild(box);
      }
      box.dataset.owner = name;
      const range = box.querySelector('input');
      if (document.activeElement !== range) {
        range.value = volumeOf(screenKey(name));
        box.lastChild.textContent = range.value + '%';
      }
    }
    const peer = !mine && room.peers.get(peerId);
    const low = peer && peer.asked && peer.asked.s ? ' · qualidade reduzida (lag)' : '';
    tile.querySelector('.tag').textContent = mine ? 'Sua tela' : open ? `Tela de ${name}${low}` : `${name} está transmitindo`;
  }
  function makeTile(id) {
    const tile = el('div', id === 'me' ? 'tile me' : 'tile');
    const video = el('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    tile.append(video, el('div', 'avatar'), el('div', 'tag'));
    tile.title = 'Clique para ampliar';
    tile.addEventListener('click', () => {
      if (theater) { solo = solo === id ? null : id; return paintTheater(); }
      focusedTile = focusedTile === id ? null : id;
      return render();
    });
    tile.addEventListener('dblclick', () => enterTheater(id));
    const big = el('button', 'tile-full');
    big.type = 'button';
    big.title = 'Tela cheia';
    big.appendChild(icon('expand'));
    big.addEventListener('click', (e) => { e.stopPropagation(); if (theater) { solo = solo === id ? null : id; paintTheater(); } else enterTheater(id); });
    tile.appendChild(big);
    tiles.set(id, tile);
    $('grid').appendChild(tile);
    return tile;
  }

  function makeRow(id) {
    const li = el('li');
    const top = el('div', 'member-row');
    top.append(el('div', 'avatar'), el('span', 'member-name'), el('span', 'flags'));
    li.appendChild(top);
    if (id !== 'me') {
      li.appendChild(el('div', 'member-info'));
      const label = el('div', 'member-volume');
      const range = el('input');
      range.type = 'range';
      range.min = 0;
      range.max = 100;
      range.setAttribute('aria-label', 'Volume desta pessoa');
      range.addEventListener('input', () => {
        const peer = room && room.peers.get(id);
        if (!peer) return;
        cfg.volumes[peer.name] = Number(range.value);
        save();
        applyVolume(peer);
        range.nextSibling.textContent = range.value + '%';
      });
      label.append(range, el('span'));
      li.appendChild(label);
      const again = el('button', 'link replay', '⟳ reconectar');
      again.type = 'button';
      again.addEventListener('click', () => { if (room) { room.reconnect(id); toast('Refazendo a ligação…'); } });
      li.appendChild(again);
    }
    rows.set(id, li);
    $('members').appendChild(li);
    return li;
  }

  const CONNECTION = { new: 'conectando…', connecting: 'conectando…', disconnected: 'instável…', failed: 'tentando de novo…', closed: 'reconectando…' };

  function linkStatus(peer) {
    if (peer.connection === 'connected') return '';
    const via = room.voiceOf(peer).via;
    const tries = peer.retries ? `reconectando (tentativa ${peer.retries + 1})…` : CONNECTION[peer.connection] || 'conectando…';
    if (!via) return tries;
    return via.name === 'servidor' ? 'voz pelo servidor · ' + tries : `voz via ${via.name}`;
  }

  function paint(id, person) {
    const tile = tiles.get(id) || makeTile(id);
    const row = rows.get(id) || makeRow(id);

    const video = tile.querySelector('video');
    const track = person.video;
    const current = video.srcObject && video.srcObject.getVideoTracks()[0];
    const wanted = person.cam && track ? track : null;
    if ((current || null) !== wanted) video.srcObject = wanted ? new MediaStream([wanted]) : null;
    if (wanted && video.paused) video.play().catch(() => {});
    tile.classList.toggle('has-video', !!wanted);
    tile.classList.toggle('mirror', id === 'me' && cfg.mirror);
    tile.classList.toggle('big', focusedTile === id);
    paintAvatar(tile.querySelector('.avatar'), person.name, person.photo);
    const suffix = person.deaf ? ' 🔇' : person.muted ? ' (mudo)' : '';
    tile.querySelector('.tag').textContent = person.name + suffix + (person.status ? ` — ${person.status}` : '');

    paintAvatar(row.querySelector('.avatar'), person.name, person.photo);
    row.querySelector('.member-name').textContent = person.name + (id === 'me' ? ' (você)' : '');
    const flags = row.querySelector('.flags');
    flags.replaceChildren();
    flags.style.display = 'flex';
    if (person.muted) flags.appendChild(icon('mic-off'));
    if (person.deaf) flags.appendChild(icon('head-off'));
    paintSpeaking(id, person.speaking);
  }

  function paintSpeaking(id, on) {
    const tile = tiles.get(id);
    const row = rows.get(id);
    if (tile) tile.classList.toggle('speaking', on);
    const pip = tiles.get(id + SCREEN) && tiles.get(id + SCREEN).querySelector('.cam-pip');
    if (pip) pip.classList.toggle('speaking', on);
    if (row) row.classList.toggle('speaking', on);
  }

  // Quem transmite a tela com a câmera ligada aparece como numa live: a câmera pequena sobre a tela.
  // A posição escolhida por quem transmite vale para todos; cada um pode mover só na própria tela.
  const movedPips = new Map(); // quadro da tela -> posição que eu escolhi para a câmera de um amigo
  const unit = (v) => Math.max(0, Math.min(1, Number(v) || 0));

  function placePip(pip, pos) {
    const x = unit(pos.x) * 100;
    const y = unit(pos.y) * 100;
    pip.style.left = x + '%';
    pip.style.top = y + '%';
    pip.style.transform = `translate(${-x}%, ${-y}%)`;
  }

  function makePip(screenId, mine) {
    const pip = el('div', 'cam-pip');
    pip.title = 'Arraste para mudar de lugar';
    const video = el('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    pip.append(video);
    let drag = null;
    pip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const box = pip.getBoundingClientRect();
      drag = { dx: e.clientX - box.left, dy: e.clientY - box.top, pos: null };
      pip.setPointerCapture(e.pointerId);
    });
    pip.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const area = pip.parentElement.getBoundingClientRect();
      drag.pos = {
        x: unit((e.clientX - drag.dx - area.left) / Math.max(1, area.width - pip.offsetWidth)),
        y: unit((e.clientY - drag.dy - area.top) / Math.max(1, area.height - pip.offsetHeight)),
      };
      placePip(pip, drag.pos);
    });
    const drop = () => {
      const pos = drag && drag.pos;
      drag = null;
      if (!pos) return;
      if (!mine) { movedPips.set(screenId, pos); return; }
      cfg.camPos = pos;
      save();
      if (room) room.setState({ camPos: pos });
    };
    pip.addEventListener('pointerup', drop);
    pip.addEventListener('pointercancel', drop);
    ['click', 'dblclick'].forEach((n) => pip.addEventListener(n, (e) => e.stopPropagation()));
    pip.dragging = () => !!drag;
    return pip;
  }

  function paintCamPip(id, track, mine, pos) {
    const screenId = id + SCREEN;
    const screenTile = tiles.get(screenId);
    const own = tiles.get(id);
    const show = !!(screenTile && track && !screenTile.classList.contains('closed'));
    if (own) own.classList.toggle('merged', show);
    let pip = screenTile && screenTile.querySelector('.cam-pip');
    if (!show) { if (pip) pip.remove(); return; }
    if (!pip) screenTile.appendChild((pip = makePip(screenId, mine)));
    const video = pip.querySelector('video');
    const current = video.srcObject && video.srcObject.getVideoTracks()[0];
    if (current !== track) video.srcObject = new MediaStream([track]);
    if (video.paused) video.play().catch(() => {});
    pip.classList.toggle('mirror', mine && cfg.mirror);
    if (!pip.dragging()) placePip(pip, movedPips.get(screenId) || pos || DEFAULTS.camPos);
    if (focusedTile === id) focusedTile = screenId;
  }

  // Junta várias mudanças seguidas em um desenho só (setTimeout também funciona em segundo plano).
  let renderTimer = null;
  function renderSoon() {
    if (renderTimer) return;
    renderTimer = setTimeout(() => { renderTimer = null; render(); }, 80);
  }

  function render() {
    const silent = muted || deaf;
    all('[data-act=mute]').forEach((b) => {
      b.classList.toggle('off', silent);
      b.setAttribute('aria-pressed', silent);
      b.querySelector('use').setAttribute('href', silent ? '#i-mic-off' : '#i-mic');
    });
    all('[data-act=deaf]').forEach((b) => {
      b.classList.toggle('off', deaf);
      b.setAttribute('aria-pressed', deaf);
      b.querySelector('use').setAttribute('href', deaf ? '#i-head-off' : '#i-head');
    });
    all('[data-act=cam]').forEach((b) => {
      b.classList.toggle('on', !!camStream);
      b.setAttribute('aria-pressed', !!camStream);
      b.querySelector('use').setAttribute('href', camStream ? '#i-cam' : '#i-cam-off');
    });
    all('[data-act=appaudio]').forEach((b) => {
      b.hidden = !T.appAudio.supported();
      b.classList.toggle('on', !!appShare);
      b.setAttribute('aria-pressed', !!appShare);
    });
    all('[data-act=screen]').forEach((b) => {
      b.hidden = !canShare();
      b.classList.toggle('on', !!screenShare);
      b.setAttribute('aria-pressed', !!screenShare);
    });
    const name = cfg.name || 'Você';
    $('me-name').textContent = name;
    paintAvatar($('me-avatar'), name, myPhoto());
    const key = cfg.pttKey.replace(/^Key|^Digit/, '');
    $('me-mode').textContent = !room ? 'fora da sala' : { voice: 'detecção de voz', ptt: `aperte ${key} para falar`, open: 'microfone aberto' }[cfg.mode];
    $('ptt-btn').hidden = cfg.mode !== 'ptt';
    if (!room) { sceneSync(); return; }

    paint('me', {
      name, photo: myPhoto(), muted: silent, deaf, speaking, cam: !!camStream,
      video: camStream && (camTrack || camStream.getVideoTracks()[0]),
    });
    const ids = new Set(['me']);
    if (screenShare) {
      ids.add('me' + SCREEN);
      paintScreen('me' + SCREEN, name, screenShare.stream.getVideoTracks()[0], true);
    }
    if (appShare) {
      ids.add('me' + MUSIC);
      paintMusic('me' + MUSIC, name, true);
    }
    room.peers.forEach((peer) => {
      ids.add(peer.id);
      if (peer.state.app) {
        ids.add(peer.id + MUSIC);
        paintMusic(peer.id + MUSIC, peer.name, false);
      }
      if (!peer.state.screen) { watching.delete(peer.id); dispensadas.delete(peer.id); } else if (!dispensadas.has(peer.id)) watching.add(peer.id);
      room.watchScreen(peer.id, watching.has(peer.id));
      if (peer.state.screen && peer.screen) {
        ids.add(peer.id + SCREEN);
        paintScreen(peer.id + SCREEN, peer.name, peer.screen, false);
      }
      paint(peer.id, {
        name: peer.name, ...peer.state, video: peer.video,
        status: linkStatus(peer),
      });
      syncAudio(peer);
      const range = rows.get(peer.id).querySelector('input[type=range]');
      if (document.activeElement !== range) range.value = volumeFor(peer);
      range.nextSibling.textContent = range.value + '%';
    });
    paintCamPip('me', camStream && (camTrack || camStream.getVideoTracks()[0]), true, cfg.camPos);
    room.peers.forEach((peer) => paintCamPip(peer.id, peer.state.cam && peer.video, false, peer.state.camPos));
    [tiles, rows].forEach((map) => map.forEach((node, id) => {
      if (!ids.has(id)) { node.remove(); map.delete(id); }
    }));
    audios.forEach((audio, id) => {
      if (!ids.has(id)) { audio.srcObject = null; audios.delete(id); mic.dropVoice(id); }
    });
    if (focusedTile && !ids.has(focusedTile)) focusedTile = null;
    const n = Array.from(tiles.values()).filter((t) => !t.classList.contains('merged')).length;
    tiles.forEach((t, id) => t.classList.toggle('big', focusedTile === id));
    $('grid').classList.toggle('focused', !!focusedTile && n > 1);
    $('grid').style.setProperty('--cols', Math.ceil(Math.sqrt(n)));
    $('grid').style.setProperty('--cols-narrow', n > 3 ? 2 : 1);
    $('alone').hidden = room.peers.size > 0;
    $('grid').classList.toggle('has-others', room.peers.size > 0);
    $('grid').classList.toggle('has-screen', !!$('grid').querySelector('.tile.screen:not(.me):not(.closed)'));
    paintTheater();
    layout();
    sceneSync();
  }

  // A cena dos potes: uma cabeça por pessoa. Os quadros de pessoa somem; telas transmitidas continuam no mosaico.
  // ---------- Programa: a chamada vira um programa de TV ----------
  // Qualquer um aperta o botão vermelho da mesa de som e o programa entra no ar para todos: a câmera passa a
  // cortar sozinha (close em quem fala, reações, plano aberto), com vinheta, efeitos e intervalo comercial.
  // O estado vai com um número de versão: vale sempre o mais novo, e quem chega depois copia de quem já está.
  let show = { v: 0, on: false, brk: 0, pl: false, caos: false }, brkTimer = 0, adTimer = 0;
  // O que vai e vem pela rede sobre o programa, sempre conferido: versão, no ar, intervalo, plateia.
  const showDe = (s) => ({ v: Number(s.v) || 0, on: !!s.on, brk: s.on ? Number(s.brk) || 0 : 0, pl: !!s.pl, caos: !!s.caos, host: s.on && typeof s.host === 'string' ? s.host.slice(0, 40) : '', deb: s.on ? debDe(s.deb) : null });
  // Debate: tema, ordem de quem fala, segundos por pessoa e a hora em que começou. Todo o resto sai do relógio, igual em todos os aparelhos.
  function debDe(d) { if (!d || typeof d !== 'object') return null; const o = Array.isArray(d.o) ? d.o.filter((x) => typeof x === 'string').slice(0, 12).map((x) => x.slice(0, 40)) : [], t0 = Number(d.t0) || 0; return o.length && t0 ? { t: String(d.t || '').slice(0, 90), o, s: Math.max(15, Math.min(180, Number(d.s) || 60)), t0 } : null; }
  const loc = (id) => (room && id === room.id ? 'me' : id);                              // na cena, eu sou sempre 'me'
  function nomeDe(id) { if (room && id === room.id) return cfg.name || 'Você'; const p = room && room.peers.get(id); if (p) return p.name; const b = bots.find((x) => x.id === id); return b ? b.name : 'alguém'; }
  const ADS = [
    ['Água de Pote Premium', 'A mesma água. Há trinta dias. Agora num tom dourado que só o tempo dá.', 'Não beba.'],
    ['Tira-Pó Turbo', 'Seu amigo sumiu e o pote dele já parece um sótão? Uma passada e ele volta a ser só ausente.', 'Não devolve o amigo.'],
    ['Pescoço Nunca Mais', 'Cansado de carregar o corpo para todo lado? Venha morar num pote. Vista para a prateleira.', 'Sujeito a disponibilidade de prateleira.'],
    ['Curso de Leitura Labial para Potes', 'Entenda o que seu colega diz quando o microfone dele está mudo. Ou finja melhor.', 'Resultados podem variar. Muito.'],
    ['Bolhas Gourmet', 'Bolhas artesanais, sopradas uma a uma por quem não parava de falar.', 'Contém ar.'],
    ['Despertador Otimista', 'Toca só quando você já acordou. Nunca mais seja contrariado por um relógio.', 'Não desperta.'],
    ['Seguro Soneca', 'Dormiu na chamada por mais de quinze minutos? A gente jura que ninguém viu.', 'Todo mundo viu.'],
    ['Rádio Que Só Toca a Sua Música', 'Para quem divide a chamada, mas não o gosto musical.', 'Os outros continuam ouvindo.'],
  ];
  function showApply(next, fresh) {
    const was = show; show = showDe(next);
    const inBreak = show.brk > Date.now();
    if (show.on && T.mostraMesa && !document.body.classList.contains('programa')) T.mostraMesa(4500);
    document.body.classList.toggle('programa', show.on);
    $('no-ar').hidden = !show.on; $('mesa-ui').hidden = !show.on; if (!show.on) $('gc').hidden = true;
    if (T.cena) { T.cena.setShow({ on: show.on, brk: inBreak, host: show.host ? loc(show.host) : '', caos: show.caos }); if (was.on !== show.on && tvList.length) { if (show.on) tvMini = false; setTimeout(sceneSync); } }
    clearTimeout(brkTimer); clearInterval(adTimer);
    $('comercial').hidden = !inBreak;
    if (inBreak) {
      let n = Math.floor(Math.random() * ADS.length);
      const ad = () => { const a = ADS[n++ % ADS.length]; $('com-titulo').textContent = a[0]; $('com-texto').textContent = a[1]; $('com-rodape').textContent = '* ' + a[2]; $('comercial').classList.remove('troca'); void $('comercial').offsetWidth; $('comercial').classList.add('troca'); };
      const tick = () => { $('com-tempo').textContent = Math.max(0, Math.ceil((show.brk - Date.now()) / 1000)) + ' s'; };
      ad(); tick(); let secs = 0; adTimer = setInterval(() => { tick(); if (++secs % 8 === 0) ad(); }, 1000);
      brkTimer = setTimeout(() => { if (show.brk && show.brk <= Date.now() + 50) showApply({ ...show, brk: 0 }, true); }, Math.max(0, show.brk - Date.now()));   // cada aparelho volta sozinho na hora marcada
    }
    if (!show.on || inBreak) semCartaz();
    T.sons.intervalo(inBreak);
    if (fresh) {                                           // só quem viu a mudança acontecer ouve a vinheta e vê a cartela
      const wasBreak = was.brk > Date.now() - 1500;
      if (show.on && !was.on) { T.sons.abre(); T.music.abafar(11500); if (T.cena && T.cena.abre) T.cena.abre(); card(); } else if (show.on && !inBreak && wasBreak) T.sons.toca('volta'); else if (!show.on && was.on) T.sons.toca('volta');
    }
    debLiga(); $('mesa-deb').textContent = show.deb ? 'Encerrar debate' : 'Debate'; if (!show.on) $('debate-form').hidden = true;
    $('mesa-brk').textContent = inBreak ? 'Voltar do intervalo' : 'Intervalo'; $('mesa-pl').textContent = show.pl ? 'Plateia: ligada' : 'Plateia: desligada'; $('mesa-pl').classList.toggle('on', show.pl); $('mesa-caos').textContent = show.caos ? 'Caos: ligado' : 'Caos: desligado'; $('mesa-caos').classList.toggle('on', show.caos); $('sabota').hidden = !(show.on && show.caos && !inBreak && (!show.host || (room && show.host === room.id)));
  }
  // A cartela acompanha a música da abertura: faixas de cinema, fachos de luz e o nome no acorde final.
  let cartaz = 0;
  function card() {
    const c = $('cartela'), eu = room && show.host === room.id, nomes = eu ? [] : [cfg.name || '']; if (room) room.peers.forEach((peer) => { if (peer.id !== show.host) nomes.push(peer.name); }); if (ensaio) for (const b of bots) nomes.push(b.name);      // o apresentador abre a vinheta; a cartela é dos convidados
    const lista = [...new Set(nomes.map((n) => String(n || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), vai = lista.length > 6 ? [...lista.slice(0, 5), 'mais ' + (lista.length - 5)] : lista;      // em ordem alfabética: a mesma cartela para todos
    const com = document.createElement('span'), quem = document.createElement('span'); com.className = 'com'; com.textContent = 'com'; quem.textContent = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' }).format(vai); $('cartela-com').replaceChildren(...(vai.length ? [com, quem] : []));
    c.hidden = false; c.classList.remove('entra'); void c.offsetWidth; c.classList.add('entra'); document.body.classList.add('abrindo'); clearTimeout(cartaz);
    cartaz = setTimeout(() => { c.hidden = true; document.body.classList.remove('abrindo'); }, 11200);
  }
  function semCartaz() { clearTimeout(cartaz); $('cartela').hidden = true; document.body.classList.remove('abrindo'); }
  function showSet(patch) {
    if (!room) return;
    const next = Object.assign({}, show, patch, { v: Math.max(show.v, Date.now()) + 1 });
    showApply(next, true); room.setState({ show: { ...show } }); room.sendFx({ show: { ...show } });
  }
  const showToggle = () => showSet({ on: !show.on, brk: 0, deb: null, host: !show.on && room ? room.id : '' });      // quem põe no ar é o apresentador
  const breakToggle = () => { if (show.on) showSet({ brk: show.brk > Date.now() ? 0 : Date.now() + 60000 }); };
  function sfx(id) { if (!room) return; T.sons.toca(id); if (T.cena) T.cena.fx(id); room.sendFx({ s: id }); }
  // Sabotagens do modo caos: o anfitrião aperta, todo mundo vê. O alvo é quem está falando; sem ninguém falando, um qualquer.
  const PERGUNTAS = ['Qual foi a última mentira que você contou?', 'Quem aqui você deixaria numa ilha deserta?', 'Qual o seu talento mais inútil?', 'O que você pesquisou hoje e não contaria a ninguém?', 'Qual foi o seu pior corte de cabelo?', 'Você lavou as mãos antes de vir?', 'Que cheiro tem a sua casa?', 'Quem te deve dinheiro nesta sala?', 'Qual figurinha você mais usa e por quê?', 'Descreva o seu dia usando só um barulho.'];
  let perguntaT = 0;
  function sabotar(tipo, alvo, extra, meu) {
    if (!T.cena) return; const id = alvo ? loc(alvo) : '';
    if (tipo === 'pergunta') { const p = $('caos-pergunta'); p.textContent = (alvo ? nomeDe(alvo) + ', ' : '') + (extra || PERGUNTAS[0]).replace(/^./, (ch) => alvo ? ch.toLowerCase() : ch); p.hidden = false; p.classList.remove('entra'); void p.offsetWidth; p.classList.add('entra'); clearTimeout(perguntaT); perguntaT = setTimeout(() => { p.hidden = true; }, 7000); T.sons.sinal('gongo'); T.cena.caos('luz', id); }
    else { if (tipo === 'buzina') T.sons.toca('buzina'); T.cena.caos(tipo, id); }
  }
  function sabota(tipo) {
    if (!room || !show.on || !show.caos) return; const ids = [room.id]; room.peers.forEach((p) => ids.push(p.id)); if (ensaio) for (const b of bots) ids.push(b.id);
    const fala = T.cena.quemFala(), outros = ids.filter((i) => i !== room.id), alvo = fala && fala !== 'me' ? fala : outros.length ? outros[Math.floor(Math.random() * outros.length)] : room.id, extra = tipo === 'pergunta' ? PERGUNTAS[Math.floor(Math.random() * PERGUNTAS.length)] : '';
    sabotar(tipo, alvo, extra, true); room.sendFx({ c: [tipo, alvo, extra] });
  }
  function showFx(peer, x) {
    if (typeof x.s === 'string') { T.sons.toca(x.s); if (T.cena) T.cena.fx(x.s); }
    if (typeof x.e === 'string' && T.cena && peer) T.cena.emote(peer.id, x.e);
    if (Array.isArray(x.c) && T.cena && show.caos) sabotar(String(x.c[0]), typeof x.c[1] === 'string' ? x.c[1] : '', String(x.c[2] || ''), false);
    if (x.show && typeof x.show === 'object' && Number(x.show.v) > show.v) showApply(showDe(x.show), true);
  }
  // O vídeo fica por cima do desenho 3D; onde o terminal passa na frente dele, abro um recorte no vídeo.
  function recorte(tr) {
    const g = $('grid'); if (!tr || (!digitando && !g.style.clipPath) || g.hidden) { if (g.style.clipPath && !digitando) g.style.clipPath = ''; return; }
    if (!digitando) { g.style.clipPath = ''; return; }
    const b = g.getBoundingClientRect(), u = tr.width / 0.398, x = tr.left - b.left - u * 0.031, y = tr.top - b.top - u * 0.031, w = u * 0.46, h = u * 0.262, r = u * 0.05, k = u * 0.42;
    const caixa = (X, Y, W, H, R) => `M${X + R} ${Y}h${W - 2 * R}a${R} ${R} 0 0 1 ${R} ${R}v${H - 2 * R}a${R} ${R} 0 0 1 ${-R} ${R}h${2 * R - W}a${R} ${R} 0 0 1 ${-R} ${-R}v${2 * R - H}a${R} ${R} 0 0 1 ${R} ${-R}z`;
    g.style.clipPath = `path(evenodd, "M-9 -9H${b.width + 9}V${b.height + 9}H-9z${caixa(x, y, w, h, r)}${caixa(x + (w - k) / 2, y + h, k, u * 0.12, u * 0.01)}")`;
  }

  // ---------- Ajuda ----------
  // Muita coisa mora em teclas e em objetos da bancada. Na primeira chamada o app mostra tudo uma vez; depois fica no "?".
  const TOQUE = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  function pintaAjuda() {
    const q = TOQUE ? 'Toque' : 'Clique', sec = (t, linhas) => { const s = el('section'); s.append(el('h3', '', t)); const ul = el('ul'); for (const [a, b] of linhas) { const li = el('li'); li.append(el('b', '', a), el('span', '', b)); ul.append(li); } s.append(ul); return s; };
    const blocos = [sec('No painel', [['Programa', 'O botão vermelho põe o programa no ar: vinheta, câmeras, plateia e debate. O mostrador é o relógio.'], ['Raios', 'As teclas de latão em volta do mostrador tocam os efeitos de som.'], ['Chat', q + ' para escrever sem sair da cena.'], ['Tela', 'Abre as opções: transmitir a tela, só o som de um programa, ou ver em tela cheia.'], ['Arquivos', 'Os arquivos da turma. A gaveta abre e pisca quando chega algo novo.'], ['Música', 'Música para todos, com a opção de dublar.']]),
      sec('No seu pote', [['Microfone e fone', 'Ligam e desligam o seu som.'], ['Câmera', 'A sua cabeça copia o seu rosto. A imagem não sai do aparelho.'], ['Caretas', 'Riso, susto, choro, beijo e outras, para quando a voz não basta.'], ['Camarim', 'Troca de cabeça, cabelo, chapéu e óculos.'], ['Púlpito', 'É o lugar do anfitrião: quem abriu o programa ou, fora dele, quem está há mais tempo na chamada.']])];
    if (!TOQUE) blocos.push(sec('No teclado', [['Enter', 'Escreve no chat.'], ['M', 'Dubla a música que está tocando.'], ['Esc', 'Fecha o que estiver aberto.'], ['?', 'Abre esta ajuda.'], [CARETAS.map((x) => x[2]).join(' '), 'Caretas: ' + CARETAS.map((x) => x[3].toLowerCase()).join(', ') + '.'], ['1 a 0', 'Efeitos de som, com o programa no ar.'], ['Arrastar', 'Solte um arquivo na janela para mandar à caixa.']]));
    $('ajuda-corpo').replaceChildren(...blocos);
  }
  function abreAjuda(on) { const a = $('ajuda'); if (on) pintaAjuda(); a.hidden = !on; if (!on) { try { localStorage.setItem('brains-ajuda', '1'); } catch (_) { /* sem armazenamento */ } } }
  let ajudaVista = false; try { ajudaVista = localStorage.getItem('brains-ajuda') === '1'; } catch (_) { /* sem armazenamento */ }
  function primeiraVez() { if (ajudaVista || !room) return; ajudaVista = true; setTimeout(() => { if (!room || show.on) return; abreAjuda(true); if (T.cena && T.cena.dicas) T.cena.dicas(9000); }, 2200); }
  function ligarAjuda() {
    $('ajuda-btn').addEventListener('click', () => abreAjuda($('ajuda').hidden)); $('ajuda-ok').addEventListener('click', () => abreAjuda(false)); $('ajuda').addEventListener('click', (e) => { if (e.target === $('ajuda')) abreAjuda(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('ajuda').hidden) return abreAjuda(false); if (e.key !== '?' || !room || e.ctrlKey || e.metaKey || (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]'))) return; e.preventDefault(); abreAjuda($('ajuda').hidden); });
  }

  // ---------- Debate ----------
  // Cada pessoa tem a sua vez: 3 segundos de chamada, o tempo de fala, e no fim 20 segundos de votação e o resultado.
  const D_VEZ = 3000, D_VOTO = 20000, D_FIM = 9000;
  let debTimer = 0, debEra = '', meuVoto = null, debSeg = -1;
  function debAgora() {
    const d = show.deb; if (!d || !show.on || show.brk > Date.now()) return null; const e = Date.now() - d.t0, volta = D_VEZ + d.s * 1000, n = d.o.length;
    if (e < 0) return { fase: 'vez', i: 0, resta: D_VEZ - e };
    if (e < n * volta) { const i = Math.floor(e / volta), x = e - i * volta; return x < D_VEZ ? { fase: 'vez', i, resta: D_VEZ - x } : { fase: 'fala', i, resta: volta - x }; }
    const v = e - n * volta; return v < D_VOTO ? { fase: 'voto', resta: D_VOTO - v } : v < D_VOTO + D_FIM ? { fase: 'fim', resta: D_VOTO + D_FIM - v } : null;
  }
  function apura() {
    const d = show.deb, c = new Map(d.o.map((id) => [id, 0])), soma = (v) => { if (v && typeof v === 'object' && Number(v.d) === d.t0 && c.has(v.q)) c.set(v.q, c.get(v.q) + 1); };
    soma(meuVoto); if (room) room.peers.forEach((p) => soma(p.state.voto)); if (ensaio) bots.forEach((b, i) => soma({ d: d.t0, q: d.o[(Math.floor(d.t0 / 1000) + i * 5) % d.o.length] }));
    const max = Math.max(...c.values()); return { c, max, quem: max > 0 ? d.o.filter((id) => c.get(id) === max) : [] };
  }
  function debLiga() { clearInterval(debTimer); debTimer = 0; if (show.deb && show.on) { debTimer = setInterval(debTick, 200); debTick(); } else { debEra = ''; $('debate').hidden = true; if (T.cena) T.cena.setShow({ vez: null }); } }
  function debTick() {
    const a = debAgora(), box = $('debate'), d = show.deb; box.hidden = !a;
    if (!a) { if (debEra) { debEra = ''; if (T.cena) T.cena.setShow({ vez: null }); } if (d && Date.now() > d.t0 + d.o.length * (D_VEZ + d.s * 1000) + D_VOTO + D_FIM) { show.deb = null; clearInterval(debTimer); $('mesa-deb').textContent = 'Debate'; } return; }
    const chave = a.fase + (a.i === undefined ? '' : a.i), vez = a.i === undefined ? '' : d.o[a.i], seg = Math.ceil(a.resta / 1000), lista = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' });
    if (chave !== debEra) {
      debEra = chave; box.dataset.fase = a.fase; $('deb-tema').textContent = d.t; $('deb-votos').replaceChildren();
      if (a.fase === 'vez') { T.sons.sinal('gongo'); if (T.cena) T.cena.setShow({ vez: loc(vez) }); $('deb-quem').textContent = 'Vez de ' + nomeDe(vez); }
      else if (a.fase === 'fala') $('deb-quem').textContent = nomeDe(vez);
      else if (a.fase === 'voto') {
        T.sons.sinal('gongo'); if (T.cena) T.cena.setShow({ vez: null }); $('deb-quem').textContent = 'Quem venceu?';
        $('deb-votos').replaceChildren(...d.o.filter((id) => !room || id !== room.id).map((id) => { const b = el('button', 'btn small', nomeDe(id)); b.type = 'button'; b.addEventListener('click', () => { meuVoto = { d: d.t0, q: id }; if (room) room.setState({ voto: meuVoto }); for (const x of $('deb-votos').children) x.classList.toggle('on', x === b); }); return b; }));
      } else {
        const r = apura(); $('deb-quem').textContent = r.quem.length === 1 ? 'Venceu: ' + nomeDe(r.quem[0]) : r.quem.length ? 'Empate: ' + lista.format(r.quem.map(nomeDe)) : 'Ninguém votou';
        if (r.quem.length) { T.sons.toca('aplausos'); if (T.cena) for (const id of d.o) T.cena.emote(loc(id), r.quem.includes(id) ? (r.quem.length === 1 ? 'gargalhada' : 'sorriso') : ['choro', 'tedio', 'triste', 'deboche'][Math.floor(Math.random() * 4)]); } else T.sons.toca('grilos');
      }
    }
    $('deb-tempo').textContent = a.fase === 'fim' ? '' : Math.floor(seg / 60) + ':' + String(seg % 60).padStart(2, '0'); box.classList.toggle('acabando', a.fase === 'fala' && seg <= 10);
    $('deb-barra').style.transform = 'scaleX(' + (a.fase === 'fala' ? a.resta / (d.s * 1000) : a.fase === 'voto' ? a.resta / D_VOTO : 1).toFixed(3) + ')';
    $('deb-passa').hidden = !(a.fase === 'fala' || a.fase === 'vez') || !room || !(vez === room.id || show.host === room.id || !room.peers.has(vez));
    if (a.fase === 'fala' && seg <= 5 && seg !== debSeg) T.sons.sinal('tique'); debSeg = seg;
  }

  // ---------- Caixa de arquivos ----------
  // Tudo o que a turma manda (pelo chat, pela caixa ou arrastando para a janela) fica guardado na caixa de papelão da
  // bancada. Chegou coisa nova de outra pessoa: o dossiê rosa salta até alguém abrir a caixa.
  let caixaVisto = Number(localStorage.getItem('brains-caixa-visto')) || 0;
  function arquivos() { const ch = T.chatUi.chat; return ch ? Array.from(ch.messages.values()).filter((m) => m.file && !m.file.voice).sort((a, b) => b.at - a.at) : []; }
  function caixaSync() {
    if (!T.cena) return; const l = arquivos(), eu = T.chatUi.chat ? T.chatUi.chat.me : '', aberta = !$('arquivos').hidden;
    if (aberta && l.length && l[0].at > caixaVisto) { caixaVisto = l[0].at; try { localStorage.setItem('brains-caixa-visto', String(caixaVisto)); } catch (_) { /* sem armazenamento */ } }
    T.cena.setProps({ arquivos: l.length, novos: l.filter((m) => m.at > caixaVisto && m.author !== eu).length }); if (aberta) pintaCaixa(l);
  }
  function abreCaixa(on) { $('arquivos').hidden = !on || !room; caixaSync(); }
  const QUANDO = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  function pintaCaixa(l) {
    const ul = $('arquivos-lista'), ch = T.chatUi.chat; $('arquivos-vazia').hidden = l.length > 0;
    ul.replaceChildren(...l.slice(0, 60).map((m) => {
      const li = el('li'), tipo = m.file.type.split('/')[0], txt = el('div', 'arq-txt'), b = el('button', 'tecla-placa'), pr = ch.progress.get(m.file.id);
      li.append(el('span', 'arq-ico', tipo === 'image' ? 'Foto' : tipo === 'video' ? 'Vídeo' : tipo === 'audio' ? 'Som' : /pdf|text|word|document/.test(m.file.type) ? 'Texto' : /zip|rar|7z|tar/.test(m.file.type + m.file.name) ? 'Zip' : 'Arquivo'));
      txt.append(el('strong', '', m.file.name), el('small', 'muted-text', (m.name || 'alguém') + ' · ' + T.chatUi.tamanho(m.file.size) + ' · ' + QUANDO.format(new Date(m.at)))); li.append(txt);
      b.type = 'button'; b.textContent = pr !== undefined ? 'Baixando ' + Math.round((pr || 0) * 100) + '%' : 'Baixar'; b.disabled = pr !== undefined; b.addEventListener('click', () => T.chatUi.salvar(m.file));
      ch.blob(m.file.id).then((blob) => { if (blob) { b.textContent = 'Salvar'; b.disabled = false; } }).catch(() => {}); li.append(b); return li;
    }));
  }
  function ligarCaixa() {
    $('arquivos-fecha').addEventListener('click', () => abreCaixa(false));
    $('arquivos-manda').addEventListener('click', () => $('arquivos-arquivo').click());
    $('arquivos-arquivo').addEventListener('change', (e) => { const f = Array.from(e.target.files); e.target.value = ''; if (f.length) T.chatUi.enviarArquivos(f); });
    T.chatUi.aoArquivo = () => caixaSync();
    // arrastar um arquivo para a janela manda direto para a caixa
    const tem = (e) => room && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'); let sai = 0;
    addEventListener('dragover', (e) => { if (!tem(e)) return; e.preventDefault(); document.body.classList.add('soltando'); clearTimeout(sai); sai = setTimeout(() => document.body.classList.remove('soltando'), 250); });
    addEventListener('drop', (e) => { if (!tem(e)) return; e.preventDefault(); document.body.classList.remove('soltando'); if (e.target.closest && e.target.closest('#chat')) return; const f = Array.from(e.dataTransfer.files); if (f.length) { T.chatUi.enviarArquivos(f); toast(f.length > 1 ? f.length + ' arquivos foram para a caixa.' : 'Arquivo na caixa: ' + f[0].name); } });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') fechaMenus(); });
    $('telas-fecha').addEventListener('click', () => { $('telas').hidden = true; }); $('music-fecha').addEventListener('click', () => T.music.toggleAdd(false));
    $('telas-tela').addEventListener('click', () => { if (!screenShare) $('telas').hidden = true; toggleScreen(); }); $('telas-som').addEventListener('click', () => { if (!appShare) $('telas').hidden = true; toggleAppAudio(); }); $('telas-cheia').addEventListener('click', () => { $('telas').hidden = true; telaCheia(); });
    $('telas-tv').addEventListener('click', () => { tvSize(!tvMini); $('telas').hidden = true; }); $('telas-canal').addEventListener('click', tvNext); document.addEventListener('fullscreenchange', () => setTimeout(barraSync, 50));
  }

  // ---------- Dublagem ----------
  // Ligada, a minha cabeça canta a música da sala, para todo mundo ver. Se eu falar de verdade, a boca volta a ser minha.
  let dublando = false;
  const MODO_CANTO = { som: 'ouvindo a voz', letra: 'pela letra', curtir: 'só no balanço' };
  function dublar(on) {
    if (!room) return; dublando = !!on; room.setState({ dubla: dublando }); sceneSync(); pintaDubla();
    if (dublando && !T.music.state.playing) toast('Dublagem ligada. Ponha uma música para tocar e a sua cabeça canta junto.');
  }
  let avisada = '';
  function pintaDubla() {
    const falta = dublando && T.cena && T.cena.canto ? T.cena.canto.falta : ''; if (falta && falta !== avisada) { avisada = falta; toast(T.music.relogio && (T.music.relogio() || {}).kind === 'radio' ? 'Esta rádio não me deixa ouvir o som, então não sei quando alguém canta. A cabeça vai só curtir o ritmo.' : 'Não achei a letra desta música, então não sei onde entra a voz. A cabeça vai só curtir o ritmo.'); }
    const m = dublando && T.cena && T.cena.canto ? MODO_CANTO[T.cena.canto.modo] || '' : '', b = $('music-dubla'); if (!b) return;
    b.classList.toggle('on', dublando); b.setAttribute('aria-pressed', String(dublando)); b.lastChild.textContent = dublando ? 'Dublando' + (m ? ' ' + m : '') : 'Dublar a música'; const e = $('emo-dubla'); if (e) e.classList.toggle('on', dublando);
  }

  // ---------- Conversa na própria cena ----------
  // Enter (ou um clique no terminal) traz o monitor para perto e eu escrevo nele. O campo de texto de verdade fica
  // invisível por trás: é ele que recebe o teclado, o corretor e o colar. O que os outros escrevem vira balão no pote
  // de cada um; com o programa no ar ou a TV em close, vira um recado no canto.
  let digitando = false, recadoFim = 0;
  function digitar(on) {
    const campo = $('linha'); if (!campo || !T.cena || digitando === !!on && !on) return;
    digitando = !!on && !!room; T.chatUi.lendo = digitando; document.body.classList.toggle('digitando', digitando); $('linha-acoes').hidden = !digitando;
    T.cena.setProps({ digita: digitando, rola: 0, rascunho: digitando ? campo.value : '' });
    if (digitando) { T.chatUi.lido(); campo.focus({ preventScroll: true }); } else campo.blur();
  }
  function recado(nome, texto) {
    const r = $('recado'); r.firstChild.textContent = nome; r.lastChild.textContent = texto.length > 180 ? texto.slice(0, 178) + '…' : texto;
    r.hidden = false; r.classList.remove('entra'); void r.offsetWidth; r.classList.add('entra'); clearTimeout(recadoFim); recadoFim = setTimeout(() => { r.hidden = true; }, 5000 + Math.min(6000, texto.length * 55));
  }
  function ligarLinha() {
    const campo = $('linha');
    campo.addEventListener('input', () => { T.cena.tecla(); T.cena.setProps({ rascunho: campo.value.replace(/\n/g, ' '), rola: 0 }); });
    campo.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); const txt = campo.value.trim(); campo.value = ''; T.cena.tecla(); T.cena.setProps({ rascunho: '', rola: 0 }); if (txt) T.chatUi.enviar(txt).catch((err) => toast(err.message)); else digitar(false); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); digitar(false); }
      else if (e.key === 'PageUp' || e.key === 'ArrowUp') { e.preventDefault(); rolar(1); } else if (e.key === 'PageDown' || e.key === 'ArrowDown') { e.preventDefault(); rolar(-1); }
    });
    campo.addEventListener('paste', (e) => { const f = Array.from(e.clipboardData.files || []); if (f.length) { e.preventDefault(); T.chatUi.enviarArquivos(f); } });
    let pos = 0; const rolar = (n) => { pos = Math.max(0, pos + n); T.cena.setProps({ rola: pos }); pos = T.cena.rola; };
    addEventListener('wheel', (e) => { if (digitando) rolar(e.deltaY < 0 ? 1 : -1); }, { passive: true });
    $('linha-arquivo').addEventListener('change', (e) => { T.chatUi.enviarArquivos(Array.from(e.target.files)); e.target.value = ''; campo.focus({ preventScroll: true }); });
    $('linha-anexo').addEventListener('click', () => $('linha-arquivo').click());
    $('linha-tudo').addEventListener('click', () => { digitar(false); $('open-chat').click(); });
    $('linha-fecha').addEventListener('click', () => digitar(false));
    addEventListener('keydown', (e) => { if (e.key !== 'Enter' || digitando || !room || e.ctrlKey || e.metaKey || e.altKey || !$('chat').hidden || (e.target && e.target.closest && e.target.closest('input, textarea, select, button, a, summary, [contenteditable]'))) return; e.preventDefault(); digitar(true); });
    // clicar fora do terminal guarda ele de volta (o rascunho fica)
    addEventListener('pointerdown', (e) => { if (!digitando || e.target.closest('#linha-acoes')) return; const r = T.cena.termRect; if (r && e.clientX > r.left - 30 && e.clientX < r.left + r.width + 30 && e.clientY > r.top - 40 && e.clientY < r.top + r.height + 110) { e.preventDefault(); campo.focus({ preventScroll: true }); return; } digitar(false); }, true);
    T.chatUi.aoChegar = (m, meu) => { const txt = m.text || (m.file ? (m.file.voice ? 'mandou um áudio' : 'mandou ' + m.file.name) : ''); if (!txt || !T.cena) return; if (/^!\w/.test(txt)) return; if (!T.cena.balao(meu ? null : m.name, txt) && !meu && !digitando) recado(m.name, txt); };
  }

  // ---------- Caretas ----------
  // Um rosto inteiro com um toque (ou uma tecla): vale para a minha cabeça em todas as telas.
  const CARETAS = [['riso', '😄', 'R', 'Riso'], ['gargalhada', '😂', 'G', 'Gargalhada'], ['sorriso', '😊', 'S', 'Sorriso'], ['surpresa', '😮', 'O', 'Surpresa'], ['raiva', '😠', 'B', 'Bravo'], ['triste', '😢', 'T', 'Triste'], ['nojo', '🤢', 'N', 'Nojo'], ['duvida', '🤨', 'D', 'Desconfiado'],
    ['tedio', '🙄', 'E', 'Tédio'], ['lingua', '😛', 'L', 'Língua'], ['piscadela', '😉', 'P', 'Piscadela'], ['beijo', '😘', 'K', 'Beijo'], ['ai', '😖', 'A', 'Ai!'], ['susto', '😱', 'U', 'Susto'], ['sim', '👍', 'Y', 'Sim'], ['nao', '👎', 'X', 'Não'],
    ['choro', '😭', 'C', 'Choro'], ['caraca', '🫢', 'Q', 'Queixo caído'], ['pensando', '🤔', 'H', 'Pensando'], ['deboche', '😏', 'W', 'Deboche'], ['vergonha', '😳', 'V', 'Vergonha'], ['bocejo', '🥱', 'Z', 'Bocejo'], ['zonzo', '😵‍💫', 'J', 'Zonzo']];
  // Os rostinhos são desenho nosso, na mesma letra acesa das teclas: um disco âmbar com o rosto vazado.
  const OLHO = { ponto: '<ellipse cx="8.5" cy="9.8" rx="1.3" ry="1.8"/><ellipse cx="15.5" cy="9.8" rx="1.3" ry="1.8"/>', feliz: '<path d="M6.6 10.6q1.9-2.8 3.8 0M13.6 10.6q1.9-2.8 3.8 0"/>', fecha: '<path d="M6.6 9.7q1.9 1.7 3.8 0M13.6 9.7q1.9 1.7 3.8 0"/>', aberto: '<circle cx="8.4" cy="9.6" r="2.5" class="v"/><circle cx="15.6" cy="9.6" r="2.5" class="v"/><circle cx="8.4" cy="9.6" r=".9"/><circle cx="15.6" cy="9.6" r=".9"/>', aperta: '<path d="M6.8 8.2l3.2 1.7-3.2 1.7M17.2 8.2L14 9.9l3.2 1.7"/>', cima: '<circle cx="8.4" cy="9.6" r="2.5" class="v"/><circle cx="15.6" cy="9.6" r="2.5" class="v"/><circle cx="9" cy="8" r="1.1"/><circle cx="16.2" cy="8" r="1.1"/>', pisca: '<ellipse cx="8.5" cy="9.8" rx="1.3" ry="1.8"/><path d="M13.6 10.4q1.9-2.6 3.8 0"/>', xis: '<path d="M7 8.2l3 3M10 8.2l-3 3M14 8.2l3 3M17 8.2l-3 3"/>', meia: '<path d="M6.4 8.9h4M13.6 8.9h4"/><path class="c" d="M7.2 9.2h2.6a1.3 1.5 0 0 1-2.6 0zM14.4 9.2H17a1.3 1.5 0 0 1-2.6 0z"/>' };
  const SOB = { bravo: '<path d="M6 6.2l4.2 1.9M18 6.2l-4.2 1.9"/>', triste: '<path d="M6 7.5l3.6-1.7M18 7.5l-3.6-1.7"/>', um: '<path d="M6 7.2h4M13.8 5.6q2-1.4 4 .2"/>', alto: '<path d="M6.4 5.9q2-1.3 4 0M13.6 5.9q2-1.3 4 0"/>' };
  const BOCA = { riso: '<path class="c" d="M6.6 13.3h10.8a5.4 5.2 0 0 1-10.8 0z"/>', sorriso: '<path d="M7.5 14.3q4.5 4.2 9 0"/>', o: '<ellipse class="c" cx="12" cy="16" rx="2.1" ry="2.7"/>', grito: '<ellipse class="c" cx="12" cy="16.2" rx="3.3" ry="3.9"/>', triste: '<path d="M8 17.2q4-4 8 0"/>', onda: '<path d="M7.5 16.2q1.5-2.2 3 0t3 0t3 0"/>', torto: '<path d="M8.5 16.3q4.2.6 7-2.2"/>', reto: '<path d="M8.5 15.9h7"/>', lingua: '<path d="M7.5 14q4.5 3.2 9 0"/><path class="l" d="M10.8 15.7h4v2.5a2 2 0 0 1-4 0z"/>', beijo: '<path d="M10.8 13.4q2.8.4.6 2q2.6.8-.6 2.5"/>' };
  const EXTRA = { gota: '<path class="g" d="M17.6 11.8q2 3 0 4.2q-2-1.2 0-4.2z"/>', rio: '<path class="g" d="M7.3 11.8h2.3v7.6l-2.3-1.2zM14.4 11.8h2.3v6.4l-2.3 1.2z"/>', coracao: '<path class="l" d="M17.8 14.2c-1.8-2-4 .4-1.9 2.2l1.9 1.6 1.9-1.6c2.1-1.8-.1-4.2-1.9-2.2z"/>', rubor: '<ellipse class="r" cx="6.2" cy="13.2" rx="1.8" ry="1.1"/><ellipse class="r" cx="17.8" cy="13.2" rx="1.8" ry="1.1"/>', queixo: '<path d="M13.4 20.4q2.4-.4 2.8-3"/>' };
  const JOIA = 'M3.8 10.6h3.4v9.2H3.8zM8.8 10.8L12 3.9c1.9 0 2.8 1.2 2.5 3l-.5 2.7h4.7c1.4 0 2.2 1.1 1.9 2.4l-1.6 6.2c-.3 1-1.1 1.6-2.1 1.6H8.8z';
  const ROSTOS = { riso: ['feliz', '', 'riso'], gargalhada: ['aperta', '', 'riso', 'gota'], sorriso: ['ponto', '', 'sorriso'], surpresa: ['aberto', 'alto', 'o'], raiva: ['ponto', 'bravo', 'triste'], triste: ['ponto', 'triste', 'triste'], nojo: ['aperta', '', 'onda'], duvida: ['ponto', 'um', 'torto'], tedio: ['cima', '', 'reto'], lingua: ['feliz', '', 'lingua'], piscadela: ['pisca', '', 'sorriso'], beijo: ['fecha', '', 'beijo', 'coracao'], ai: ['aperta', 'triste', 'triste'], susto: ['aberto', 'alto', 'grito'], choro: ['fecha', 'triste', 'triste', 'rio'], caraca: ['ponto', 'alto', 'grito'], pensando: ['cima', 'um', 'torto', 'queixo'], deboche: ['meia', '', 'torto'], vergonha: ['aberto', '', 'reto', 'rubor'], bocejo: ['fecha', '', 'grito', 'gota'], zonzo: ['xis', '', 'onda'] };
  function rostinho(k) {
    const dentro = k === 'sim' ? `<path class="d" d="${JOIA}"/>` : k === 'nao' ? `<path class="d" transform="rotate(180 12 12)" d="${JOIA}"/>` : k === 'dubla' ? '<rect class="d" x="8.5" y="2.5" width="7" height="12" rx="3.5"/><path class="t" d="M5 11.3a7 7 0 0 0 14 0M12 18.3v3M8.2 21.5h7.6"/>' : (([o, s, b, x]) => '<circle class="d" cx="12" cy="12" r="10.5"/>' + (EXTRA.rubor && x === 'rubor' ? EXTRA.rubor : '') + OLHO[o] + (SOB[s] || '') + BOCA[b] + (x && x !== 'rubor' ? EXTRA[x] : ''))(ROSTOS[k]);
    const e = el('span', 'rostinho'); e.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + dentro + '</svg>'; return e;
  }
  function careta(kind) { if (!room || !T.cena) return; T.cena.emote(null, kind); room.sendFx({ e: kind }); }

  // ---------- Ensaio: bonecos para testar sozinho ----------
  // Três cabeças de mentira que conversam entre si (falas longas, pausas, um "aham" de vez em quando), para ver o
  // programa, os cortes e os efeitos sem precisar de mais ninguém. Só existem neste aparelho e somem quando alguém entra.
  let ensaio = false, botTimer = 0;
  const bots = [{ id: 'bot1', name: 'Zé Ensaio', head: 'mecanico~e1~t3', pitch: 115 }, { id: 'bot2', name: 'Dona Deixa', head: 'diplomata~c5~e3', pitch: 210 }, { id: 'bot3', name: 'Tio Teste', head: 'anciao~f1~t1', pitch: 95 }];
  for (const b of bots) { b.at = 0; b.amp = 0; b.fake = (now) => ({ ...(T.cena.daSilaba ? T.cena.daSilaba(b.sil, now - b.at, b.amp) : { jaw: 0 }), tone: b.tone || 0, voiced: now }); }
  const talk = { who: -1, until: 0, next: 0 };
  function botTick() {
    const now = performance.now();
    if (now > talk.until) {                                // troca a vez: outra pessoa, ou um silêncio
      const quiet = Math.random() < 0.22; let who = Math.floor(Math.random() * bots.length); if (who === talk.who) who = (who + 1) % bots.length;
      talk.who = quiet ? -1 : who; talk.until = now + (quiet ? 900 + Math.random() * 3500 : 2200 + Math.random() * Math.random() * 16000); talk.next = now + 250;
    }
    const say = (b, loud) => { b.at = now; b.amp = loud; b.sil = T.cena.silaba(); b.tone = (Math.random() - 0.4) * 1.2; T.sons.fala(b.pitch * (1 + b.tone * 0.15)); };
    if (Math.random() < 0.0035 && T.cena) T.cena.emote(bots[Math.floor(Math.random() * bots.length)].id, CARETAS[Math.floor(Math.random() * CARETAS.length)][0]);      // uma careta de vez em quando
    if (talk.who >= 0 && now > talk.next) { say(bots[talk.who], 0.5 + Math.random() * 0.45); talk.next = now + (Math.random() < 0.16 ? 380 + Math.random() * 500 : 150 + Math.random() * 90); }   // sílabas, com pausas entre palavras
    if (talk.who >= 0 && Math.random() < 0.006) say(bots[(talk.who + 1 + Math.floor(Math.random() * 2)) % bots.length], 0.45);                  // um "aham" de quem ouve
  }
  function setEnsaio(on) {
    ensaio = !!on; clearInterval(botTimer); botTimer = 0;
    if (ensaio) { talk.until = 0; botTimer = setInterval(botTick, 40); }
    sceneSync();
  }
  let jarUi = null, tvList = [], tvNow = null, tvMini = false, shelfSig = '';
  function tvNext() {
    if (tvList.length < 2) return;
    tvNow = tvList[(tvList.indexOf(tvNow) + 1) % tvList.length];
    $('grid').classList.add('troca'); setTimeout(() => $('grid').classList.remove('troca'), 350);     // chuvisco de troca de canal
    sceneSync();
  }
  function tvSize(mini) { tvMini = mini; sceneSync(); }
  setInterval(() => { if (room && !document.hidden) tvNext(); }, 15000);
  function propSync() {
    if (!T.cena || !T.cena.mounted) return;
    const badge = $('chat-badge');
    const chat = T.chatUi && T.chatUi.chat, canal = (T.chatUi && T.chatUi.channel) || 'geral';
    const msgs = room && chat ? chat.list(canal).slice(-40).map((m) => ({ n: m.author === chat.me ? 'eu' : m.name || '?', t: m.text || (m.file ? 'enviou ' + (m.file.name || 'um arquivo') : '') })) : [];
    T.cena.setProps({ msgs, canal, inCall: !!room, music: $('open-music').classList.contains('on') && !!T.music.state.playing, unread: badge.hidden ? 0 : parseInt(badge.textContent, 10) || 0 });
    caixaSync();
  }
  // Dentro da chamada, os meus botões são teclas da cena (régua de comando). O HTML fica para o teclado e o leitor de tela,
  // e volta a aparecer quando a régua sai de vista. A tecla copia o estado do botão.
  const botaoBarra = (k) => ({ emo: $('jar-emo'), look: $('jar-look'), power: $('jar-power'), screen: document.querySelector('#controls [data-act=screen]'), appaudio: document.querySelector('#controls [data-act=appaudio]') })[k] || document.querySelector('#jar-ui [data-act=' + k + ']');
  // ---------- Tela cheia e o menu da tela ----------
  const cheia = () => theater || !!document.fullscreenElement;
  function telaCheia() {
    if (cheia()) { exitTheater(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
    else if (tvList.length && !show.on) enterTheater(null);
    else if (window.desktopApp && window.desktopApp.fullWindow) window.desktopApp.fullWindow(true).catch(() => {});
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Este navegador não deixou abrir a tela cheia.'));
    else toast('Este navegador não tem tela cheia.');
    setTimeout(barraSync, 400);
  }
  function telasSync() {
    if ($('telas').hidden) return; const n = tvList.length, dono = tvNow && tiles.get(tvNow) ? (tvNow === 'me' + SCREEN ? 'você' : nomeDe(tvNow.slice(0, -SCREEN.length)) || 'alguém') : '';
    $('telas-estado').textContent = n ? 'No ar: ' + (dono === 'você' ? 'a sua tela' : 'a tela de ' + dono) + (n > 1 ? ' (e mais ' + (n - 1) + ')' : '') : appShare ? 'No ar: só o som' : 'Sem sinal. Ninguém está transmitindo.';
    const pinta = (id, on, pode, liga, desliga, dica, nao) => { const b = $(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = !pode; b.querySelector('b').textContent = on ? desliga : liga; b.querySelector('small').textContent = pode ? dica : nao; };
    pinta('telas-tela', !!screenShare, canShare(), 'Transmitir a minha tela', 'Parar de transmitir', 'Uma janela, uma aba ou a tela toda', 'Este aparelho não permite');
    pinta('telas-som', !!appShare, T.appAudio.supported(), 'Transmitir só o som', 'Parar o som', 'O som de outro programa, sem imagem', 'Este aparelho não permite');
    pinta('telas-cheia', cheia(), true, 'Tela cheia', 'Sair da tela cheia', 'Esc para sair', '');
    $('telas-tv').hidden = !n; $('telas-tv').textContent = tvMini ? 'Ver grande' : 'Minimizar'; $('telas-canal').hidden = n < 2;
  }
  // Um menu de cada vez, sempre em cima do instrumento dele. `onde` vem da cena, que sabe em que ponto da tela a peça está.
  const MENUS = { caixa: 'arquivos', tv: 'telas', radio: 'music' };
  function fechaMenus(menos) { if (menos !== 'caixa' && !$('arquivos').hidden) abreCaixa(false); if (menos !== 'tv') $('telas').hidden = true; if (menos !== 'radio' && T.music && T.music.aberta) T.music.toggleAdd(false); if (menos !== 'emo' && !$('caretas').hidden) $('jar-emo').click(); }
  function ancora() {
    if (!T.cena || !T.cena.onde) return; const solta = innerWidth < 700 || !room;
    for (const k in MENUS) { const m = $(MENUS[k]); if (m.hidden) continue; const p = solta ? null : T.cena.onde(k); m.classList.toggle('presa', !!p); if (!p) { m.style.left = m.style.right = m.style.bottom = m.style.maxHeight = ''; continue; }
      const w = m.offsetWidth, x = Math.max(12, Math.min(innerWidth - w - 12, p.x - w / 2)); m.style.left = x.toFixed(0) + 'px'; m.style.right = 'auto'; m.style.bottom = (innerHeight - p.y + 8).toFixed(0) + 'px'; m.style.maxHeight = Math.max(220, p.y - 24).toFixed(0) + 'px'; m.style.setProperty('--bico', Math.max(26, Math.min(w - 26, p.x - x)).toFixed(0) + 'px'); }
  }
  setInterval(ancora, 200);
  // Quem é o anfitrião: com o programa no ar, quem o abriu; fora dele, quem está há mais tempo na chamada. Todos os aparelhos
  // fazem a mesma conta, com o que cada um conta de si.
  function anfitriao() {
    if (!room) return ''; if (show.on && show.host) { if (show.host === room.id) return 'me'; if (room.peers.has(show.host)) return show.host; }
    let quem = 'me', t = Number(room.state.desde) || Infinity, id = String(room.id); room.peers.forEach((p) => { const d = Number(p.state.desde) || Infinity; if (d < t || (d === t && String(p.id) < id)) { t = d; quem = p.id; id = String(p.id); } }); return quem;
  }
  function barraSync() { if (!T.cena || !T.cena.barra) return; for (const k of ['mute', 'deaf', 'cam', 'emo', 'look']) { const b = botaoBarra(k); if (!b) continue; const on = k === 'look' ? !$('camarim').hidden : b.classList.contains('on'), off = b.classList.contains('off'); T.cena.barra.estado(k, { on, off, risco: off || (k === 'cam' && !on) }); }
    T.cena.barra.estado('screen', { on: !!screenShare }); T.cena.barra.estado('appaudio', { on: !!appShare }); T.cena.barra.estado('full', { on: cheia() }); T.cena.barra.estado('gear', { on: !$('settings').hidden }); telasSync(); }
  function sceneSync() {
    if (!T.cena) return;
    T.cena.mount($('cena'), $('cena-ui'));
    T.cena.onForget = () => sceneSync();
    T.cena.onPosto = (k) => { const b = { power: 'jar-power', look: 'jar-look', ant: 'jar-prev', prox: 'jar-next', nome: 'jar-name' }[k]; if (!b) return; if (k === 'nome') $(b).focus(); else $(b).click(); };
    { const n = $('jar-name'); T.cena.posto.nome({ nome: n.value, foco: document.activeElement === n, caret: n.value.length }); }
    T.cena.onBarra = (k) => { if (k === 'full') return telaCheia(); if (k === 'gear') { openSettings(); return barraSync(); } if (k === 'screen' && !canShare()) return toast('Este aparelho não deixa transmitir a tela.'); if (k === 'appaudio' && !T.appAudio.supported()) return toast('Este aparelho não deixa transmitir o som de outro programa.'); if (k === 'emo') fechaMenus('emo'); const b = botaoBarra(k); if (b) b.click(); }; barraSync();
    T.cena.onAct = (act) => {
      if (!room) return;
      if (act.startsWith('sfx:')) sfx(act.slice(4)); else if (act === 'show') showToggle(); else if (act === 'break') { if (show.on) breakToggle(); else toast('O intervalo é para quando o programa está no ar.'); }
      else if (act === 'chat') { fechaMenus(); digitar(!digitando); } else if (MENUS[act]) { fechaMenus(act); if (act === 'caixa') abreCaixa($('arquivos').hidden); else if (act === 'radio') T.music.toggleAdd(); else { $('telas').hidden = !$('telas').hidden; telasSync(); } ancora(); }
    };
    // A transmissão é encaixada em cima da tela da TV 3D.
    T.cena.onLayout = () => {
      const tr = T.cena.termRect; recorte(tr);
      if (digitando && tr) { const la = $('linha-acoes'); la.style.left = (tr.left + tr.width / 2) + 'px'; la.style.top = Math.min(innerHeight - 46, tr.top - 58) + 'px'; }
      const r = T.cena.tvRect, g = $('grid');
      const bar = $('tv-bar');
      if (!r || !document.body.classList.contains('tela')) { ['left', 'top', 'width', 'height'].forEach((k) => { g.style[k] = ''; }); bar.hidden = true; return; }
      g.style.left = r.left + 'px'; g.style.top = r.top + 'px'; g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
      // os botões ficam ao lado da TV; sem espaço, embaixo dela
      const lado = r.left + r.width + 176 < innerWidth; bar.hidden = tvMini; bar.classList.toggle('lado', lado); bar.style.left = (lado ? r.left + r.width * 1.035 + 10 : r.left + r.width / 2) + 'px'; bar.style.top = (lado ? r.top : Math.min(innerHeight - 52, r.top + r.height * 1.1)) + 'px';
    };
    // Com transmissão no programa, cada divisão do quadro tem o seu lugar para a legenda e os recados.
    T.cena.onCaosSom = (k) => T.sons.caos(k);
    $('sel-cena').value = T.cena.qualidadeFixa; $('sel-cena').addEventListener('change', (e) => T.cena.escolheQualidade(e.target.value));
    $('sel-luz').value = T.cena.clima; $('sel-luz').addEventListener('change', (e) => T.cena.escolheClima(e.target.value));
    for (const k of ['agua', 'contato', 'reflexo']) { $('sel-' + k).value = T.cena.opcoes[k] || 'auto'; $('sel-' + k).addEventListener('change', (e) => T.cena.escolheOpcao(k, e.target.value)); }
    T.cena.onQuality = (q) => toast(q ? 'Tirei alguns efeitos visuais para a chamada ficar fluida.' : 'Passei para o modo leve para a chamada ficar fluida. Dá para mudar nas configurações.');
    let plateiaAt = 0; T.cena.onPlateia = (k) => { const now = performance.now(); if (!show.on || !show.pl || show.brk > Date.now() || now - plateiaAt < (k === 'riso' ? 5000 : 15000)) return; plateiaAt = now; T.sons.plateia(k); };
    T.cena.onPalco = (modo) => { document.body.classList.remove('palco', 'palco-conteudo', 'palco-comenta', 'palco-canto', 'palco-mesa'); if (modo) document.body.classList.add('palco', 'palco-' + modo); if (modo === 'conteudo' || modo === 'mesa') $('gc').hidden = true; };
    // Legenda de quem está no quadro.
    T.cena.onShot = (kind, name, off) => {
      const g = $('gc'), showIt = show.on && kind !== 'aberto' && kind !== 'fora' && kind !== 'mesa' && !!name;
      g.hidden = !showIt; if (!showIt) return;
      g.firstChild.textContent = name; const anf = show.host && name === nomeDe(show.host); g.lastChild.textContent = T.cena.abrindo ? (anf ? 'o seu anfitrião' : 'esta noite no Brainshow') : anf && kind !== 'reacao' ? 'apresentação' : off ? 'ausente, direto do pote' : kind === 'reacao' ? 'ouvindo' : kind === 'dupla' ? 'com a palavra' : 'ao vivo';
      g.classList.remove('entra'); void g.offsetWidth; g.classList.add('entra');
    };
    if (!T.cena.clockSlot.firstChild) { const t = el('span', 'clock-call'); t.dataset.callTime = ''; T.cena.clockSlot.append(t); }
    jarUi = jarUi || $('jar-ui');
    if (jarUi.parentNode !== T.cena.slot) { T.cena.slot.append(jarUi); jarUi.hidden = false; }
    document.body.classList.toggle('na-chamada', !!room);
    const power = jarUi.querySelector('#jar-power');
    power.title = room ? 'Sair da chamada' : 'Entrar na chamada';
    power.querySelector('span').textContent = room ? 'Sair' : 'Entrar';
    const head = cfg.avatar || 'capita';
    if (!room) {
      // Fora da chamada: ela continua ao fundo, sem som. Quem está lá aparece acordado, e a boca mexe quando fala.
      const list = [{ id: 'me', me: true, name: cfg.name || '', head, online: false, lobby: true }];
      if (presence) presence.list().filter((p) => !p.me).forEach((p) => list.push({ id: 'p:' + p.id, name: p.name, head: p.avatar, fake: mime(p.id) }));
      document.body.classList.remove('tela');
      T.cena.sync(list);
      if (dublando) { dublando = false; pintaDubla(); }
      $('ensaio').hidden = true; if (ensaio) { ensaio = false; clearInterval(botTimer); botTimer = 0; }
      T.cena.setProps({ host: '', tela: false, big: false, palco: false }); digitar(false); $('telas').hidden = true; $('arquivos').hidden = true; propSync();
      return;
    }
    T.cena.onPose = (pose) => { if (room) room.sendFace(pose); };
    // Quem chegou com o programa já no ar copia o estado de quem está na chamada, sem vinheta.
    room.peers.forEach((peer) => { const s = peer.state.show; if (s && Number(s.v) > show.v) showApply(showDe(s), false); });
    const list = [{ id: 'me', me: true, name: cfg.name || 'Você', head, track: muted || deaf ? null : mic.track, dubla: dublando }];
    room.peers.forEach((peer) => T.cena.merge(peer.state.shelf));   // cada aparelho conta quem já viu
    room.peers.forEach((peer) => list.push({ id: peer.id, name: peer.name, head: peer.state.head, dubla: !!peer.state.dubla, peer, track: peer.state.muted ? null : room.voiceOf(peer).track }));
    if (ensaio) for (const b of bots) list.push({ id: b.id, name: b.name, head: b.head, fake: b.fake, bot: true, dubla: dublando });
    primeiraVez(); T.sons.carrega(); if (document.fonts && !sceneSync.fontes) { sceneSync.fontes = true; document.fonts.load("20px 'Brainshow Script'").catch(() => {}); document.fonts.load("20px 'Brainshow Caps'").catch(() => {}); }
    $('ensaio').hidden = false; $('ensaio').textContent = ensaio ? 'Encerrar o ensaio' : 'Ensaiar com bonecos'; $('ensaio').classList.toggle('on', ensaio);
    T.cena.sync(list);
    const mine = T.cena.shelf();
    const sig = mine.map((s) => s.n + (s.d || '')).join('|');
    if (sig !== shelfSig) { shelfSig = sig; room.setState({ shelf: mine }); } else room.state.shelf = mine;
    // Na TV passa uma transmissão por vez. Com mais de uma, o canal muda sozinho de tempos em tempos.
    tvList = [];
    tiles.forEach((tile, id) => { tile.style.display = 'none'; if (id.endsWith(SCREEN)) tvList.push(id); });
    if (tvList.length) { if (!tvList.includes(tvNow)) tvNow = tvList[0]; tiles.get(tvNow).style.display = ''; } else { tvNow = null; tvMini = false; }
    const on = tvList.length > 0;
    $('grid').hidden = !on;
    $('grid').style.setProperty('--cols', 1);
    $('grid').style.setProperty('--cols-narrow', 1);
    document.body.classList.toggle('tela', on);
    document.body.classList.toggle('tela-mini', on && tvMini); $('mesa-tela').hidden = !on;
    $('tv-next').hidden = tvList.length < 2;
    T.cena.setProps({ host: anfitriao(), tela: on, big: on && !tvMini && !show.on, palco: on && !tvMini && show.on }); propSync();
    $('alone').hidden = true;
  }
  // Vista de fora não há som: enquanto a pessoa está falando, a boca faz uma mímica de fala.
  const mimes = new Map();
  function mime(id) {
    if (!mimes.has(id)) {
      const seed = Math.random() * 10;
      let sil = null, at = 0;
      mimes.set(id, (now) => {
        const p = presence && presence.people.get(id), t = now / 1000 + seed;
        if (p && p.speak && T.cena.silaba && Math.sin(t * 0.9) > -0.55 && (!sil || now - at > sil.dur)) { sil = T.cena.silaba(); at = now; }
        return T.cena.daSilaba ? T.cena.daSilaba(sil, now - at, 0.75) : { jaw: 0 };
      });
    }
    return mimes.get(id);
  }
  window.addEventListener('brains-cena', () => renderSoon());

  // Com o chat aberto e alguma imagem na sala, os vídeos ficam ao lado da conversa.
  function layout() {
    const chatting = !!T.chatUi.channel;
    const split = !!room && chatting;      // a cena nunca some: o terminal do chat abre sempre ao lado
    // Na tela cheia o chat fica ao lado enquanto estiver aberto.
    document.body.classList.toggle('theater-chat', theater && chatting);
    $('theater-chat').classList.toggle('active', chatting);
    $('main').classList.toggle('split', split);
    $('call').hidden = !room || (chatting && !split);
  }
  T.layout = layout;

  // Chat por cima dos vídeos na janela pequena (só o texto).
  function paintMiniChat() {
    document.body.classList.toggle('mini-chat', !!cfg.miniChat);
    $('mini-chat-toggle').classList.toggle('off', !cfg.miniChat);
    $('mini-chat-toggle').setAttribute('aria-pressed', !!cfg.miniChat);
    $('chk-mini-chat').checked = !!cfg.miniChat;
    T.chatUi.overlay();
  }
  function setMiniChat(on) { cfg.miniChat = !!on; save(); paintMiniChat(); }

  // Voz pelo servidor, para quem não tem caminho nenhum até mim.
  T.fallback.init({
    context: () => mic.ctx,
    send: (data, seq) => room && room.sendServerVoice(data, seq),
  });
  mic.onVoice = (pcm) => T.fallback.capture(pcm);
  setInterval(() => {
    const need = !!room && room.unreachable().length > 0;
    mic.configure({ stream: T.fallback.setSending(need) });
    if (room) room.peers.forEach((p) => { if (p.connection === 'connected') T.fallback.drop(p.id); });
  }, 1000);

  // Vigia o próprio som: microfone parado, processamento suspenso ou voz que parou de tocar.
  let micRetryAt = 0;
  setInterval(() => {
    if (!room) return;
    if (mic.ctx && mic.ctx.state !== 'running') mic.ctx.resume().catch(() => {});
    const raw = mic.raw && !mic.native && mic.raw.getAudioTracks()[0];
    const broken = !mic.raw || (raw && raw.readyState !== 'live');
    if (broken && Date.now() > micRetryAt) {
      micRetryAt = Date.now() + 10000;
      openMic().then(applyMicConfig).catch((err) => console.warn('microfone', err));
    }
    $('me-mode').classList.toggle('error', broken || (mic.ctx && mic.ctx.state !== 'running'));
    if (broken) $('me-mode').textContent = 'microfone parado';
    audios.forEach((a) => { if (a.paused && a.srcObject) a.play().catch(() => {}); });
    render();
  }, 2000);

  // Tempo de chamada da sala (conta desde que o primeiro de vocês entrou).
  function callTime() {
    if (!room || !room.tableStart) return '';
    const s = Math.max(0, Math.floor((Date.now() - room.tableStart) / 1000));
    const two = (v) => String(v).padStart(2, '0');
    return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  }
  setInterval(() => { all('[data-call-time]').forEach((node) => { node.textContent = callTime(); }); }, 1000);

  const reduced = (peer) => (peer.asked && (peer.asked.v || peer.asked.s) ? ' · imagem reduzida (lag)' : '');

  // Latência de cada amigo, na lista lateral.
  setInterval(() => {
    if (!room) return;
    room.peers.forEach(async (peer) => {
      const row = rows.get(peer.id);
      if (!row) return;
      const info = peer.connection === 'connected' ? await room.linkInfo(peer).catch(() => null) : null;
      row.querySelector('.member-info').textContent = info
        ? `${info.relay ? 'via retransmissor' : 'direto'}${info.ping != null ? ` · ${info.ping} ms` : ''}${reduced(peer)}`
        : linkStatus(peer);
    });
  }, 2000);

  function renderRail() {
    $('rail-rooms').replaceChildren(...cfg.rooms.map((code) => {
      const b = el('button', 'rail-btn', code.slice(0, 2));
      b.title = code;
      if (room && cfg.room === code) b.classList.add('active');
      b.addEventListener('click', () => {
        if (room && cfg.room === code) return;
        if (room) leave();
        $('in-room').value = code;
        $('in-name').focus();
      });
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        cfg.rooms = cfg.rooms.filter((r) => r !== code);
        save();
        renderRail();
        toast('Sala removida da lista.');
      });
      return b;
    }));
  }

  function copyInvite() {
    const link = location.origin + location.pathname + '#sala=' + encodeURIComponent(cfg.room);
    if (native) return native.share(link);
    navigator.clipboard.writeText(link)
      .then(() => toast('Link de convite copiado!'))
      .catch(() => toast('Código da sala: ' + cfg.room));
  }

  // ---------- tela cheia: todas as telas juntas ou uma de cada vez ----------
  let theater = false;
  let solo = null; // quadro mostrado sozinho (null = todos)

  // Na tela cheia valem os quadros com imagem; se ninguém tiver, valem todos.
  function watchable() {
    const every = Array.from(tiles.keys()).filter((id) => !tiles.get(id).classList.contains('merged'));
    const withVideo = every.filter((id) => tiles.get(id).classList.contains('has-video'));
    return withVideo.length ? withVideo : every;
  }

  function paintTheater() {
    if (solo && !tiles.has(solo)) solo = null;
    const grid = $('grid');
    grid.classList.toggle('solo', theater && !!solo);
    grid.classList.toggle('videos-only', theater && !solo && Array.from(tiles.values()).some((x) => x.classList.contains('has-video')));
    tiles.forEach((tile, id) => tile.classList.toggle('chosen', theater && solo === id));
    if (!theater) return;
    const shown = solo ? 1 : watchable().length;
    grid.style.setProperty('--cols-full', solo ? 1 : Math.ceil(Math.sqrt(shown)));
    $('theater-name').textContent = solo ? tiles.get(solo).querySelector('.tag').textContent : `Todas as telas (${shown})`;
    $('theater-all').classList.toggle('active', !solo);
  }

  function enterTheater(id) {
    if (!room) return;
    solo = id || null;
    if (!theater) {
      theater = true;
      document.body.classList.add('theater');
      layout();
      if (window.desktopApp && window.desktopApp.fullWindow) window.desktopApp.fullWindow(true).catch(() => {});
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      if (native && native.setImmersive) native.setImmersive(true);
    }
    wakeBar();
    paintTheater();
  }

  function exitTheater() {
    if (!theater) return;
    theater = false;
    solo = null;
    document.body.classList.remove('theater', 'idle');
    layout();
    if (window.desktopApp && window.desktopApp.fullWindow) window.desktopApp.fullWindow(false).catch(() => {});
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (native && native.setImmersive) native.setImmersive(false);
    paintTheater();
  }

  function cycle(step) {
    const list = watchable();
    if (!list.length) return;
    const at = list.indexOf(solo);
    solo = at < 0 ? list[step > 0 ? 0 : list.length - 1] : list[(at + step + list.length) % list.length];
    paintTheater();
  }

  // A barra some quando o mouse fica parado.
  let barTimer = null;
  function wakeBar() {
    document.body.classList.remove('idle');
    clearTimeout(barTimer);
    barTimer = setTimeout(() => theater && document.body.classList.add('idle'), 3500);
  }

  function bindTheater() {
    $('open-theater').addEventListener('click', () => enterTheater(null));
    $('theater-prev').addEventListener('click', () => cycle(-1));
    $('theater-next').addEventListener('click', () => cycle(1));
    $('theater-all').addEventListener('click', () => { solo = null; paintTheater(); });
    $('theater-exit').addEventListener('click', exitTheater);
    $('theater-chat').addEventListener('click', () => T.chatUi.open(T.chatUi.channel ? null : 'geral'));
    ['pointermove', 'pointerdown'].forEach((n) => window.addEventListener(n, () => theater && wakeBar()));
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && theater && !native) exitTheater(); });
    window.addEventListener('keydown', (e) => {
      if (!theater) return;
      if (e.key === 'Escape') exitTheater();
      else if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; // escrevendo no chat
      else if (e.key === 'ArrowLeft') cycle(-1);
      else if (e.key === 'ArrowRight') cycle(1);
      else if (e.key.toLowerCase() === 't') { solo = null; paintTheater(); }
    });
  }
  // ---------- ações ----------
  function setMute() {
    if (deaf) { deaf = false; muted = false; } else muted = !muted;
    afterVoiceToggle();
  }

  function setDeaf() {
    deaf = !deaf;
    afterVoiceToggle();
  }

  function afterVoiceToggle() {
    applyMicConfig();
    T.music.volume();
    if (room) room.setState({ muted: muted || deaf, deaf });
    render();
  }

  function setPtt(down) {
    if (pttDown === down) return;
    pttDown = down;
    applyMicConfig();
    $('ptt-btn').classList.toggle('on', down);
  }

  // ---------- configurações ----------
  function syncForm() {
    $('rng-ingain').value = cfg.inGain;
    $('out-ingain').textContent = cfg.inGain + '%';
    $('rng-outvol').value = cfg.outVol;
    $('out-outvol').textContent = cfg.outVol + '%';
    $('sel-channel').value = cfg.channel;
    all('input[name=mode]').forEach((r) => { r.checked = r.value === cfg.mode; });
    $('rng-threshold').value = cfg.threshold;
    $('out-threshold').textContent = cfg.threshold + ' dB';
    $('meter-mark').style.left = ((cfg.threshold + 80) / 70) * 100 + '%';
    $('meter-mark').hidden = cfg.mode !== 'voice';
    $('row-threshold').hidden = cfg.mode !== 'voice';
    $('row-ptt').hidden = cfg.mode !== 'ptt';
    $('set-ptt').textContent = capturingKey ? 'Aperte uma tecla…' : `Tecla: ${cfg.pttKey.replace(/^Key|^Digit/, '')} (mudar)`;
    $('chk-echo').checked = cfg.echo;
    $('chk-noise').checked = cfg.noise;
    $('chk-agc').checked = cfg.agc;
    $('sel-quality').value = cfg.quality;
    $('sel-avatar').value = baseOf(cfg.avatar);
    $('sel-screen').value = cfg.screenQuality;
    $('chk-mirror').checked = cfg.mirror;
    $('sel-buffer').value = String(cfg.buffer);
    $('chk-feedback').checked = cfg.antiFeedback;
    $('preview').classList.toggle('mirror', cfg.mirror);
    $('turn-url').value = cfg.turn.url;
    $('turn-user').value = cfg.turn.user;
    $('turn-pass').value = cfg.turn.pass;
  }

  async function openSettings() {
    $('settings').hidden = false;
    $('settings-error').textContent = '';
    syncForm();
    $('close-settings').focus();
    try {
      await refreshDevices();
      if (!mic.raw) await openMic();
      if ($('settings').hidden && !room) return mic.close(); // fechou enquanto abria
      applyMicConfig();
    } catch (err) {
      $('settings-error').textContent = explain(err, 'o microfone');
    }
  }

  function stopMicTest() {
    mic.stopMonitor();
    $('test-mic').textContent = 'Ouvir meu microfone';
    $('test-mic').classList.remove('live');
  }

  function closeSettings() {
    capturingKey = false;
    stopMicTest();
    stopPreview();
    $('settings').hidden = true;
    if (!room) mic.close();
  }

  function choose(list, id) {
    if (!id) return null;
    const d = list.find((x) => x.deviceId === id);
    return d ? { id, label: d.label } : null;
  }

  function bindSettings() {
    const reopenMic = () => openMic().then(() => { $('settings-error').textContent = ''; })
      .catch((err) => { $('settings-error').textContent = explain(err, 'o microfone'); });
    const reopenCam = async () => {
      const previewing = !!previewStream;
      try {
        stopPreview();
        if (camStream) await startCamera();
        if (previewing) await startPreview();
      } catch (err) {
        $('settings-error').textContent = explain(err, 'a câmera');
      }
    };
    const on = (id, event, fn) => $(id).addEventListener(event, (e) => { fn(e.target); save(); syncForm(); });

    on('sel-mic', 'change', (t) => {
      if (separate) cfg.androidMic = t.value;
      else cfg.mic = choose(devices.mics, t.value);
      reopenMic();
    });
    on('sel-out', 'change', (t) => {
      if (native) {
        cfg.androidOut = t.value;
        return separate ? reopenMic() : applyNativeOutput();
      }
      cfg.out = choose(devices.speakers, t.value);
      audios.forEach((a) => T.setSink(a, outId()));
      if (mic.monitor) T.setSink(mic.monitor, outId());
    });
    on('sel-cam', 'change', (t) => { cfg.cam = choose(devices.cameras, t.value); reopenCam(); });
    on('sel-quality', 'change', (t) => { cfg.quality = t.value; reopenCam(); });
    on('sel-avatar', 'change', (t) => setWho(t.value + String(cfg.avatar || '').slice(baseOf(cfg.avatar).length)));
    Object.entries(T.quality.SCREEN_PRESETS).forEach(([key, p]) => $('sel-screen').add(new Option(p.label, key)));
    on('sel-screen', 'change', (t) => { cfg.screenQuality = t.value; changeScreenQuality(); });
    on('rng-ingain', 'input', (t) => { cfg.inGain = Number(t.value); applyMicConfig(); });
    on('rng-outvol', 'input', (t) => {
      cfg.outVol = Number(t.value);
      if (room) room.peers.forEach(applyVolume);
    });
    on('sel-channel', 'change', (t) => { cfg.channel = t.value; applyMicConfig(); });
    on('rng-threshold', 'input', (t) => { cfg.threshold = Number(t.value); applyMicConfig(); });
    all('input[name=mode]').forEach((r) => r.addEventListener('change', () => {
      cfg.mode = r.value;
      save(); syncForm(); applyMicConfig(); render();
    }));
    ['echo', 'noise', 'agc'].forEach((key) => on('chk-' + key, 'change', (t) => { cfg[key] = t.checked; reopenMic(); }));
    on('chk-mirror', 'change', (t) => { cfg.mirror = t.checked; render(); });
    on('chk-mini-chat', 'change', (t) => setMiniChat(t.checked));
    on('sel-buffer', 'change', (t) => { cfg.buffer = Number(t.value); if (room) room.setBuffer(cfg.buffer); });
    on('chk-feedback', 'change', (t) => { cfg.antiFeedback = t.checked; applyMicConfig(); });
    $('notch-release').addEventListener('click', () => mic.releaseNotches());
    ['url', 'user', 'pass'].forEach((key) => on('turn-' + key, 'change', (t) => {
      cfg.turn[key] = t.value;
      const servers = iceServers();
      if (room && servers.length && cfg.turn.user && cfg.turn.pass) {
        room.setTurn(servers);
        toast('Retransmissor aplicado. Tentando conectar quem faltava…');
      }
    }));

    $('test-out').addEventListener('click', () => T.playTestSound(outId(), cfg.outVol / 100, mic)
      .catch((err) => { $('settings-error').textContent = 'Não consegui tocar o som: ' + err.message; }));
    $('test-mic').addEventListener('click', async () => {
      if (mic.monitor) return stopMicTest();
      try {
        if (!mic.raw) await openMic();
        await mic.startMonitor(outId());
        $('test-mic').textContent = 'Parar teste';
        $('test-mic').classList.add('live');
      } catch (err) {
        $('settings-error').textContent = explain(err, 'o microfone');
      }
    });
    $('test-cam').addEventListener('click', () => {
      if (previewStream) return stopPreview();
      startPreview().catch((err) => { $('settings-error').textContent = explain(err, 'a câmera'); });
    });
    $('set-ptt').addEventListener('click', () => { capturingKey = true; syncForm(); });
    $('close-settings').addEventListener('click', closeSettings);
  }

  // ---------- personagem ----------
  // Escolha de como aparecer: na entrada, no botão da barra da chamada e nas configurações.
  const WHO = [['capita', 'A Capitã'], ['forasteiro', 'O Forasteiro'], ['cientista', 'A Cientista'], ['viajante', 'A Viajante'], ['diplomata', 'A Diplomata'], ['anciao', 'O Ancião'], ['mecanico', 'O Mecânico'], ['piloto', 'O Piloto']];
  function paintWho() {
    all('[data-who] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === baseOf(cfg.avatar))));
    $('sel-avatar').value = baseOf(cfg.avatar);
    $('open-who').classList.toggle('on', !!cfg.avatar);
  }
  function closeWho() { $('who-pop').hidden = true; $('open-who').setAttribute('aria-expanded', 'false'); }
  // O visual é a cabeça de base mais as opções do camarim (pele, cabelo, acessórios), num texto curto.
  const WHO0 = WHO.length;
  if (T.turma) T.turma.aoAbrir(() => {
    WHO.length = WHO0; for (const id in T.turma.lista) WHO.unshift([id, T.turma.lista[id].nome, T.turma.lista[id].foto]);
    if (T.cena && T.cena.redress) T.cena.redress(); render(); const b = $('camarim'); if (b && !b.hidden && refazCamarim) refazCamarim();
  });
  let refazCamarim = null;
  const fotoDe = (id) => { const w = WHO.find((x) => x[0] === id); return (w && w[2]) || 'avatars/thumbs/' + (/^t\d$/.test(id) ? 'capita' : id) + '.jpg'; };
  function baseOf(look) { return String(look || 'capita').split('~')[0]; }
  async function setWho(id) {
    cfg.avatar = WHO.some((w) => w[0] === baseOf(id)) || /^t\d$/.test(baseOf(id)) ? (T.cena ? T.cena.cleanLook(id) : baseOf(id)) : 'capita';
    save(); paintWho(); closeWho();
    if (presence) presence.set({ avatar: cfg.avatar });
    if (!room) return sceneSync();
    room.setState({ head: cfg.avatar });
    render();
  }
  function buildWho() {
    all('[data-who]').forEach((box) => {
      for (const [id, label] of WHO) {
        const b = el('button'); b.type = 'button'; b.dataset.id = id; b.title = label; b.setAttribute('aria-label', label);
        if (id) { const img = el('img'); img.src = fotoDe(id); img.alt = ''; b.append(img); }
        else b.textContent = 'Eu';
        b.addEventListener('click', () => setWho(id));
        box.append(b);
      }
    });
    $('open-who').addEventListener('click', () => {
      const open = $('who-pop').hidden;
      $('who-pop').hidden = !open; $('open-who').setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWho(); });
    paintWho();
  }

  // ---------- início ----------
  function bind() {
    buildWho();
    const actions = { mute: setMute, deaf: setDeaf, cam: toggleCamera, screen: toggleScreen, appaudio: toggleAppAudio, settings: openSettings, leave: goOffline };
    all('[data-act]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.act]()));

    $('join-form').addEventListener('submit', (e) => {
      e.preventDefault();
      mic.unlock();
      const name = $('in-name').value.trim();
      if (name) { goOnline(name); enterCall(CALLS[0].id); }
    });
    $('new-code').addEventListener('click', () => { $('in-room').value = newCode(); });
    $('rail-new').addEventListener('click', () => {
      if (room) leave();
      $('in-room').value = newCode();
      $('in-name').focus();
    });
    $('go-offline').addEventListener('click', goOffline);
    // Mesa do diretor: aparece com o programa no ar, para disparar efeitos mesmo com a câmera em close.
    T.sons.mudo = () => deaf;
    T.sons.lista.forEach((fx, i) => { const b = el('button', 'pad'); b.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + T.sons.traco[fx.id] + '"/></svg>'; b.setAttribute('aria-label', fx.nome); b.dataset.fx = fx.id; b.type = 'button'; b.title = fx.nome + ' (tecla ' + ((i + 1) % 10) + ')'; b.addEventListener('click', () => sfx(fx.id)); $('mesa-ui').append(b); });
    const mb = el('button', 'mesa-btn', 'Intervalo'); mb.id = 'mesa-brk'; mb.type = 'button'; mb.addEventListener('click', breakToggle);
    const me = el('button', 'mesa-btn fim', 'Encerrar'); me.type = 'button'; me.addEventListener('click', showToggle);
    // com transmissão: automático, só a tela, ou tela e pessoa lado a lado
    const mt = el('button', 'mesa-btn'); mt.id = 'mesa-tela'; mt.type = 'button'; mt.hidden = true; const MODOS = [['auto', 'Tela: automática'], ['cheia', 'Tela: só conteúdo'], ['lado', 'Tela: lado a lado']]; let modo = 0; mt.textContent = MODOS[0][1]; mt.title = 'Como a transmissão divide o quadro com vocês';
    mt.addEventListener('click', () => { modo = (modo + 1) % 3; mt.textContent = MODOS[modo][1]; if (T.cena) T.cena.setProps({ modo: MODOS[modo][0] }); });
    const mc = el('button', 'mesa-btn', 'Caos: desligado'); mc.id = 'mesa-caos'; mc.type = 'button'; mc.title = 'O programa dá errado de propósito: cenário que quebra, câmera que erra, interrupções e imagem de fita'; mc.addEventListener('click', () => showSet({ caos: !show.caos }));
    for (const [k, rot] of [['luz', 'Luz na cara'], ['buzina', 'Buzina'], ['pergunta', 'Pergunta'], ['treme', 'Tremer o pote'], ['quebra', 'Quebrar algo']]) { const b = el('button', 'mesa-btn', rot); b.type = 'button'; b.addEventListener('click', () => sabota(k)); $('sabota').append(b); }
    // plateia: risadas e palmas ao fundo, só quando a turma quiser. Desligada, o programa é só a conversa.
    const mp = el('button', 'mesa-btn', 'Plateia: desligada'); mp.id = 'mesa-pl'; mp.type = 'button'; mp.title = 'Risadas e palmas ao fundo quando alguém ri ou empolga'; mp.addEventListener('click', () => showSet({ pl: !show.pl }));
    const md = el('button', 'mesa-btn', 'Debate'); md.id = 'mesa-deb'; md.type = 'button'; md.title = 'Um tema, um minuto para cada um, e a turma vota em quem venceu';
    md.addEventListener('click', () => { if (show.deb) return showSet({ deb: null }); const f = $('debate-form'); f.hidden = !f.hidden; if (!f.hidden) $('deb-entrada').focus(); });
    $('debate-form').addEventListener('submit', (e) => { e.preventDefault(); if (!room) return; const o = [room.id]; room.peers.forEach((p) => o.push(p.id)); if (ensaio) for (const b of bots) o.push(b.id);
      for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
      $('debate-form').hidden = true; showSet({ brk: 0, deb: { t: $('deb-entrada').value.trim() || 'tema livre', o, s: Number($('deb-seg').value) || 60, t0: Date.now() + 1200 } }); $('deb-entrada').value = ''; });
    $('deb-passa').addEventListener('click', () => { const a = debAgora(); if (a && (a.fase === 'fala' || a.fase === 'vez')) showSet({ deb: { ...show.deb, t0: show.deb.t0 - a.resta + (a.fase === 'vez' ? -show.deb.s * 1000 : 0) } }); });
    $('mesa-ui').append(mt, mp, mc, md, mb, me); ligarLinha(); ligarCaixa(); ligarAjuda();
    $('com-voltar').addEventListener('click', breakToggle);
    addEventListener('keydown', (e) => {
      if (!room || !show.on || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      if (/^[0-9]$/.test(e.key)) { const fx = T.sons.lista[(Number(e.key) + 9) % 10]; if (fx) sfx(fx.id); }
    });
    $('ensaio').addEventListener('click', () => setEnsaio(!ensaio));
    const box = $('caretas');
    { const b = document.createElement('button'); b.type = 'button'; b.id = 'emo-dubla'; b.append(rostinho('dubla'), el('small', '', 'Dublar')); b.title = 'Dublar a música (tecla M)'; b.addEventListener('click', () => dublar(!dublando)); box.appendChild(b); $('music-dubla').addEventListener('click', () => dublar(!dublando)); setInterval(() => { if (dublando) pintaDubla(); }, 1500); }
    for (const [kind, , key, name] of CARETAS) { const b = document.createElement('button'); b.type = 'button'; b.append(rostinho(kind), el('small', '', name)); b.title = name + ' (tecla ' + key + ')'; b.addEventListener('click', () => careta(kind)); box.appendChild(b); }
    $('jar-emo').addEventListener('click', () => { box.hidden = !box.hidden; if (!box.hidden) fechaMenus('emo'); $('jar-emo').classList.toggle('on', !box.hidden); });
    addEventListener('keydown', (e) => {
      if (!room || e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]'))) return;
      if (cfg.mode === 'ptt' && e.code === cfg.pttKey) return;      // a tecla de falar manda mais que a careta
      if (e.key.toUpperCase() === 'M') return dublar(!dublando);
      const c = CARETAS.find((x) => x[2] === e.key.toUpperCase()); if (c) careta(c[0]);
    });
    $('tv-min').addEventListener('click', () => tvSize(true));
    $('tv-next').addEventListener('click', tvNext);
    // TV minimizada: a transmissão continua passando nela; um clique na tela traz o close de volta.
    $('grid').addEventListener('click', (e) => { if (tvMini) { e.stopPropagation(); e.preventDefault(); tvSize(false); } }, true);
    // Controles na base do meu pote: nome, trocar de cabeça, entrar e sair.
    $('jar-name').value = cfg.name || '';
    const power = () => {
      if (room || online) return goOffline();
      const name = $('jar-name').value.trim();
      if (!name) { $('jar-name').focus(); if (T.cena && T.cena.posto) T.cena.posto.erro(); return toast('Escreva seu nome na plaquinha.'); }
      mic.unlock(); goOnline(name); enterCall(CALLS[0].id);
    };
    $('jar-power').addEventListener('click', power);
    $('jar-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') power(); });
    const turn = (step) => { const base = baseOf(cfg.avatar), i = WHO.findIndex((w) => w[0] === base); setWho(WHO[(i + step + WHO.length) % WHO.length][0] + String(cfg.avatar || '').slice(base.length)); buildLook(); };
    // Camarim: pele, cabelo e acessórios. Tudo muda na hora, no meu pote, com a câmera de perto.
    const closeLook = () => { $('camarim').hidden = true; document.body.classList.remove('camarim'); if (T.cena) T.cena.focus(false); };
    function buildLook() {
      if (!T.cena || $('camarim').hidden) return;
      const L = T.cena.lookOf(cfg.avatar), box = $('camarim-opcoes'); box.replaceChildren();
      const row = (title) => { const r = el('div', 'cam-row'); r.append(el('span', 'cam-nome', title)); const chips = el('div', 'cam-chips'); r.append(chips); box.append(r); return chips; };
      const heads = row('Cabeça');
      for (const [id, label] of WHO) { const b = el('button', 'cam-head'); b.type = 'button'; b.title = label; b.setAttribute('aria-pressed', String(id === L.base)); const img = el('img'); img.src = fotoDe(id); img.alt = label; b.append(img); b.addEventListener('click', () => { setWho(T.cena.makeLook(Object.assign({}, L, { base: id }))); buildLook(); }); heads.append(b); }
      if (T.turma && !T.turma.aberta) {
        const caixa = row('Turma'), abre = el('button', 'cam-chip', 'Abrir com a senha da turma'); abre.type = 'button'; caixa.append(abre);
        abre.addEventListener('click', () => {
          const f = el('form', 'cam-senha'), i = el('input'), b = el('button', 'btn primary', 'Abrir'), aviso = el('small', 'muted-text'); i.placeholder = 'senha da turma'; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Senha da turma'); b.type = 'submit'; f.append(i, b, aviso); caixa.replaceChildren(f); i.focus();
          f.addEventListener('submit', async (e) => { e.preventDefault(); if (!i.value.trim()) return; b.disabled = true; aviso.textContent = 'Abrindo…'; let ok = false; try { ok = await T.turma.abrir(i.value); } catch (_) { aviso.textContent = 'Não consegui baixar. Confira a internet.'; b.disabled = false; return; } if (!ok) { aviso.textContent = 'Senha errada.'; b.disabled = false; i.select(); } });
        });
      }
      for (const k in T.cena.LOOKS) {
        const group = T.cena.LOOKS[k], chips = row(group.nome);
        group.itens.forEach(([name, color], i) => {
          const b = el('button', color !== undefined ? 'cam-cor' : 'cam-chip', color !== undefined ? '' : name); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', String(L[k] === i));
          if (color) b.style.background = color; else if (color === null) b.classList.add('natural');
          b.addEventListener('click', () => { setWho(T.cena.makeLook(Object.assign({}, L, { [k]: i }))); buildLook(); }); chips.append(b);
        });
      }
    }
    refazCamarim = buildLook;
    $('jar-look').addEventListener('click', () => { const open = $('camarim').hidden; if (!open) return closeLook(); $('camarim').hidden = false; document.body.classList.add('camarim'); if (T.cena) T.cena.focus(true); buildLook(); });
    $('camarim-pronto').addEventListener('click', closeLook);
    $('camarim-sorte').addEventListener('click', () => { const L = T.cena.lookOf(cfg.avatar), r = (n) => Math.floor(Math.random() * n); L.base = WHO[r(WHO.length)][0]; for (const k in T.cena.LOOKS) L[k] = Math.random() < 0.6 ? r(T.cena.LOOKS[k].itens.length) : 0; setWho(T.cena.makeLook(L)); buildLook(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('camarim').hidden) closeLook(); });
    // Os botões de fora da chamada são peças da cena (posto de embarque). O HTML continua existindo, invisível, para o teclado
    // do celular, a tecla Tab e os leitores de tela: o campo do nome fica exatamente em cima da plaquinha 3D.
    { const nome = $('jar-name'), conta = () => { if (T.cena && T.cena.posto) T.cena.posto.nome({ nome: nome.value, foco: document.activeElement === nome, caret: nome.selectionStart || 0 }); };
      for (const ev of ['input', 'focus', 'blur', 'keyup', 'click', 'select']) nome.addEventListener(ev, () => setTimeout(conta, 0));
      const botao = { power: 'jar-power', look: 'jar-look', ant: 'jar-prev', prox: 'jar-next' };
      for (const k in botao) { $(botao[k]).addEventListener('focus', () => T.cena && T.cena.posto && T.cena.posto.foca(k)); $(botao[k]).addEventListener('blur', () => T.cena && T.cena.posto && T.cena.posto.foca(null)); }
      const encaixa = () => { if (room || document.hidden || !T.cena || !T.cena.posto || document.body.classList.contains('camarim')) return; const r = T.cena.posto.rect(); if (!r) return; const b = nome.getBoundingClientRect(); nome.style.width = r.width.toFixed(0) + 'px'; nome.style.height = r.height.toFixed(0) + 'px'; nome.style.left = (parseFloat(nome.style.left || 0) + r.left - b.left).toFixed(1) + 'px'; nome.style.top = (parseFloat(nome.style.top || 0) + r.top - b.top).toFixed(1) + 'px'; };
      setInterval(encaixa, 250); conta(); }
    new MutationObserver(barraSync).observe($('jar-ui'), { attributes: true, attributeFilter: ['class'], subtree: true });
    for (const k of ['mute', 'deaf', 'cam', 'emo', 'look', 'power']) { const b = botaoBarra(k); b.addEventListener('focus', () => { if (T.cena && b.matches(':focus-visible')) T.cena.barra.foca(k); }); b.addEventListener('blur', () => T.cena && T.cena.barra.foca(null)); }
    $('jar-prev').addEventListener('click', () => turn(-1));
    $('jar-next').addEventListener('click', () => turn(1));
    $('main').append($('status'));
    // Objetos 3D da cena: o terminal abre o chat, o rádio abre a música, a TV liga a transmissão.
    document.querySelector('#chat header').append($('text-channels'));     // os canais de texto moram no terminal
    new MutationObserver(propSync).observe($('chat-badge'), { attributes: true, childList: true, characterData: true, subtree: true });
    // Programa no ar: os botões somem para não cobrir a cena e voltam quando o mouse desce ou com um toque embaixo.
    let mesaTimer = 0;
    const mostraMesa = (ms) => { document.body.classList.add('mesa-viva'); clearTimeout(mesaTimer); mesaTimer = setTimeout(() => document.body.classList.remove('mesa-viva'), ms); };
    addEventListener('mousemove', (e) => { if (show.on && e.clientY > innerHeight - 130) mostraMesa(2200); }); addEventListener('touchstart', (e) => { const t = e.touches[0]; if (show.on && t && t.clientY > innerHeight * 0.72) mostraMesa(5000); }, { passive: true });
    $('mesa-ui').addEventListener('focusin', () => mostraMesa(6000)); T.mostraMesa = mostraMesa;
    let barTimer = 0;
    addEventListener('touchstart', (e) => { const t = e.touches[0]; if (!t || t.clientY < innerHeight - 30) return; document.body.classList.add('barra'); clearTimeout(barTimer); barTimer = setTimeout(() => document.body.classList.remove('barra'), 5000); }, { passive: true });
    addEventListener('mousemove', (e) => { if (e.clientY < innerHeight - (matchMedia('(hover: none)').matches ? 30 : 60)) return; document.body.classList.add('barra'); clearTimeout(barTimer); barTimer = setTimeout(() => document.body.classList.remove('barra'), 2500); });
    watchServer();
    addEventListener('pagehide', () => { if (presence) presence.stop(); });
    $('copy-link').addEventListener('click', copyInvite);
    $('copy-link-2').addEventListener('click', copyInvite);

    const talk = $('ptt-btn');
    talk.addEventListener('pointerdown', (e) => { talk.setPointerCapture(e.pointerId); setPtt(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => talk.addEventListener(n, () => setPtt(false)));
    talk.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (capturingKey) {
        e.preventDefault();
        if (e.code !== 'Escape') cfg.pttKey = e.code;
        capturingKey = false;
        save(); syncForm(); render();
        return;
      }
      if (e.key === 'Escape' && !$('settings').hidden) return closeSettings();
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
      if (room && cfg.mode === 'ptt' && e.code === cfg.pttKey && !typing) {
        e.preventDefault();
        setPtt(true);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === cfg.pttKey && pttDown) { e.preventDefault(); setPtt(false); }
    });
    window.addEventListener('blur', () => setPtt(false));
    window.addEventListener('pagehide', (e) => { if (!e.persisted && room) room.leave(); });
    const network = () => room && room.networkChanged();
    window.addEventListener('online', network);
    if (navigator.connection) navigator.connection.addEventListener('change', network);
    window.addEventListener('pointerdown', () => {
      audios.forEach((a) => a.paused && a.play().catch(() => {}));
      if (mic.ctx && mic.ctx.state === 'suspended') mic.ctx.resume();
    });
    // Volta de uma ligação telefônica ou da tela bloqueada.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !room) return;
      mic.unlock();
      room.wake();
      audios.forEach((a) => a.paused && a.play().catch(() => {}));
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { wakeLock = l; }, () => {});
    });
    window.addEventListener('hashchange', () => {
      if (!room) $('in-room').value = cleanCode(location.hash) || $('in-room').value;
    });
    $('google-in').addEventListener('click', () => {
      $('lobby-error').textContent = '';
      try { T.login.start(); } catch (err) { $('lobby-error').textContent = err.message; }
    });
    $('google-out').addEventListener('click', () => T.login.logout());
    T.login.onChange((user, error) => {
      if (error) { $('lobby-error').textContent = error; toast(error); }
      else if (user) {
        cfg.name = user.name;
        $('in-name').value = user.name;
        $('lobby-error').textContent = '';
        save();
      }
      renderAccount();
      if (room) room.setState({ photo: myPhoto() });
      render();
    });
    bindSettings();
    bindTheater();
  }

  T.chatUi.init({
    toast,
    paintAvatar,
    outputId: () => outId(),
    command: async (body) => { const reply = await T.music.command(body); if (reply) T.chatUi.notice(reply); },
    identity: () => ({ name: cfg.name || 'Amigo', photo: myPhoto() }),
    // Durante a gravação o microfone da chamada fica mudo, para os amigos não ouvirem o recado ao vivo.
    recordingStream: async () => {
      if (!mic.raw) await openMic();
      const source = mic.recordingStream();
      const was = muted;
      muted = true;
      afterVoiceToggle();
      return { stream: source.stream, stop: () => { source.stop(); muted = was; afterVoiceToggle(); } };
    },
  });
  T.music.init({
    toast,
    notice: (text) => T.chatUi.notice(text),
    inCall: () => !!room,
    me: () => (T.chatUi.chat ? T.chatUi.chat.me : ''),
    myName: () => cfg.name || 'Amigo',
    send: (data) => T.chatUi.chat && T.chatUi.chat.peers.forEach((_, id) => T.chatUi.chat.sendTo(id, data)),
    sendTo: (id, data) => T.chatUi.chat && T.chatUi.chat.sendTo(id, data),
    outputId: () => outId(),
    silenced: () => deaf,
    volume: () => cfg.musicVol,
    setVolume: (v) => { cfg.musicVol = v; save(); },
    youtubeKey: () => cfg.youtubeKey,
    setYoutubeKey: (v) => { cfg.youtubeKey = v; save(); },
  });
  T.chatUi.aoMudar = () => propSync();
  T.musicButton = (on) => { $('open-music').classList.toggle('on', on); propSync(); };
  $('open-music').addEventListener('click', () => { fechaMenus('radio'); T.music.toggleAdd(); ancora(); });
  // Versão do site e, nos aplicativos, a versão instalada.
  const number = document.querySelector('meta[name="numero"]').content;
  const program = /BrainsDesktop\/([\d.]+)/.exec(navigator.userAgent);
  const appLabel = program ? ` · programa ${program[1]}` : native && native.appVersion ? ` · app ${native.appVersion()}` : '';
  all('[data-version]').forEach((node) => {
    node.textContent = 'v' + number;
    node.title = `Versão ${number}${appLabel}`;
  });
  if (appLabel) document.querySelector('#join-form [data-version]').textContent += appLabel;
  // ---------- registros nas configurações ----------
  function showLogs() {
    if (!$('logs-box').open || $('settings').hidden) return;
    const box = $('logs-view');
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 30;
    box.value = T.logs.all().slice(-250).join('\n');
    if (atEnd) box.scrollTop = box.scrollHeight;
  }
  $('logs-box').addEventListener('toggle', () => { showLogs(); $('logs-view').scrollTop = $('logs-view').scrollHeight; });
  T.logs.onChange(showLogs);
  $('logs-copy').addEventListener('click', async () => {
    const text = await T.logs.text();
    navigator.clipboard.writeText(text).then(() => toast('Registros copiados.')).catch(() => toast('Não consegui copiar.'));
  });
  $('logs-save').addEventListener('click', async () => {
    const blob = new Blob([await T.logs.text()], { type: 'text/plain' });
    const name = 'brains-registros.txt';
    if (native && native.saveBegin) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      native.saveBegin(name, 'text/plain');
      native.saveChunk(btoa(binary));
      return toast(native.saveEnd() ? 'Salvo na pasta Downloads.' : 'Não consegui salvar.');
    }
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    return undefined;
  });
  $('logs-clear').addEventListener('click', () => T.logs.clear());
  const desktop = window.desktopApp;
  $('logs-open').hidden = !(desktop && desktop.openLogs);
  $('logs-open').addEventListener('click', () => desktop.openLogs());
  // Programa de Windows: escolher se a tela é desenhada pela placa de vídeo.
  if (desktop && desktop.getGraphics) {
    $('gpu-row').hidden = false;
    desktop.getGraphics().then((on) => { $('chk-gpu').checked = on; }).catch(() => {});
    $('chk-gpu').addEventListener('change', (e) => { toast('Reiniciando o programa…'); desktop.setGraphics(e.target.checked); });
  }

  bind();
  document.body.classList.toggle('desktop', /Electron\//.test(navigator.userAgent));
  $('in-name').value = cfg.name;
  T.login.receiveFromAddress();
  $('in-room').value = (location.hash.includes('sala=') && cleanCode(location.hash)) || cfg.room;
  showCall(false, T.update.hasResume()); // reiniciando por atualização: o serviço do celular continua
  renderAccount();
  // Destaca o instalador do aparelho em uso.
  const platform = /Android/.test(navigator.userAgent) ? 'android' : /Windows/.test(navigator.userAgent) ? 'windows' : '';
  if (platform) $('dl-' + platform).classList.add('mine');
  const isIphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('ios-hint').hidden = !isIphone || installed;
  if (!navigator.mediaDevices) {
    $('lobby-error').textContent = 'Este navegador não permite usar microfone aqui. Abra pelo endereço https no Chrome ou Edge.';
  }

  // ---------- aviso de atualização ----------
  T.update.init({
    // O que guardar para voltar à sala depois que a pessoa tocar em "Atualizar".
    snapshot: () => (room ? {
      room: cfg.room, name: cfg.name, id: room.id, tableStart: room.tableStart, muted, deaf, cam: !!camStream, channel: T.chatUi.channel,
      music: T.music.state, mini: document.body.classList.contains('mini'),
    } : null),
  });
  // Volta para a sala depois de atualizar.
  const resume = T.update.takeResume();
  if (resume && resume.room && resume.name) {
    resumeId = resume.id || '';
    resumeStart = Number(resume.tableStart) || 0;
    muted = !!resume.muted;
    deaf = !!resume.deaf;
    if (native) {
      if (native.stopScreen) native.stopScreen();
      if (native.stopAppAudio) native.stopAppAudio();
    }
    join(resume.room, resume.name).then(async () => {
      if (!room) return;
      if (resume.music && resume.music.queue && resume.music.queue.length) T.music.receive({ state: resume.music });
      if (resume.channel) T.chatUi.open(resume.channel);
      if (resume.mini) T.setMini(true);
      if (resume.cam) await toggleCamera();
      toast('Atualizado! Você voltou para a sala.');
    });
  }

  // Se o navegador segurar o som (por exemplo depois de reiniciar), um toque libera.
  $('sound-on').addEventListener('click', () => {
    mic.unlock();
    audios.forEach((a) => a.play().catch(() => {}));
  });
  setInterval(() => { $('sound-on').hidden = !(room && mic.ctx && mic.ctx.state === 'suspended'); }, 1500);

  // Botão voltar do Android: fecha as configurações, se abertas.
  T.back = () => {
    if (theater && $('settings').hidden) { exitTheater(); return true; }
    if ($('settings').hidden && T.chatUi.channel) { T.chatUi.open(null); return true; }
    if ($('settings').hidden) return false;
    closeSettings();
    return true;
  };

  // Janela pequena (picture-in-picture no Android, janelinha flutuante no Windows): vídeos e, se ligado, o chat.
  let chatBeforeMini = null;
  T.inCall = () => !!room;
  T.setMini = (on) => {
    const was = document.body.classList.contains('mini');
    if (on) {
      if (!was) chatBeforeMini = T.chatUi.channel;
      exitTheater();
      T.chatUi.open(null);
    }
    document.body.classList.toggle('mini', !!on);
    if (!on && was && chatBeforeMini && room) T.chatUi.open(chatBeforeMini);
    render();
    paintMiniChat();
  };
  $('mini-chat-toggle').addEventListener('click', () => setMiniChat(!cfg.miniChat));
  paintMiniChat();
  $('mini-expand').addEventListener('click', () => window.open(location.origin + location.pathname + '#expandir'));

  // Android: microfone ou fone conectado ou retirado.
  T.audioChanged = () => {
    refreshDevices().then(() => {
      const chosen = nativeChoice();
      const wanted = chosen ? `android:${chosen.input}:${chosen.output}` : micId();
      if ((room || !$('settings').hidden) && wanted !== openedMic) openMic().catch((err) => toast(explain(err, 'o microfone')));
    });
  };

  // Usado pelos testes automáticos.
  T.debug = { get room() { return room; }, mic, get cfg() { return cfg; } };
})();
