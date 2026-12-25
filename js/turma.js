// Cabeças da turma: rostos de pessoas reais, que não ficam abertos na internet. Os arquivos vão cifrados (AES-GCM) e só
// abrem com a senha da turma, digitada uma vez em cada aparelho ou trazida por um link (#turma=...). A senha nunca é
// enviada: a parte depois do # não sai do navegador, e o que fica guardado é a chave derivada dela.
(() => {
  const T = (window.Telepatia = window.Telepatia || {}), LUGAR = 'brains-turma', V = '?v=0.28.0', IT = 600000;
  let key = null, lista = {}, abrindo = null; const ouvintes = new Set();
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const pega = async (nome) => { const r = await fetch('turma/' + nome + V); if (!r.ok) throw new Error('não achei ' + nome); return new Uint8Array(await r.arrayBuffer()); };
  const decifra = (k, dado) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: dado.subarray(0, 12) }, k, dado.subarray(12));
  async function usa(k) { const ind = await pega('indice.bin'); lista = JSON.parse(new TextDecoder().decode(await decifra(k, ind.subarray(16)))); key = k; ouvintes.forEach((f) => f()); }
  const limpa = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  async function abrir(senha) {
    const ind = await pega('indice.bin'), base = await crypto.subtle.importKey('raw', new TextEncoder().encode(limpa(senha)), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: ind.subarray(0, 16), iterations: IT }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
    try { await usa(k); } catch (_) { return false; }
    try { localStorage.setItem(LUGAR, b64(await crypto.subtle.exportKey('raw', k))); } catch (_) { /* sem armazenamento: vale só agora */ }
    return true;
  }
  T.turma = {
    abrir, get aberta() { return !!key; }, get lista() { return lista; }, aoAbrir: (f) => { ouvintes.add(f); if (key) f(); },
    e: (id) => /^t\d$/.test(id), pronta: () => abrindo,
    async cabeca(id) { await abrindo; if (!key || !lista[id]) return null; return decifra(key, await pega(id + '.bin')); },
  };
  // link colado com o app já aberto: destrava na hora, sem recarregar
  addEventListener('hashchange', () => { const h = /[#&]turma=([^&]+)/.exec(location.hash); if (h) { history.replaceState(null, '', location.pathname + location.search); abrir(decodeURIComponent(h[1])).catch(() => {}); } });
  const m = /[#&]turma=([^&]+)/.exec(location.hash); let guardada = null; try { guardada = localStorage.getItem(LUGAR); } catch (_) { /* nada guardado */ }
  if (m) { history.replaceState(null, '', location.pathname + location.search); abrindo = abrir(decodeURIComponent(m[1])).catch(() => false); }
  else if (guardada) abrindo = crypto.subtle.importKey('raw', un(guardada), 'AES-GCM', true, ['decrypt']).then(usa).catch(() => { /* senha trocada: pede de novo */ });
  else abrindo = Promise.resolve();
})();
