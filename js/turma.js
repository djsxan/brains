// Cabeças da turma: rostos de pessoas reais, que não ficam abertos na internet. Os arquivos vão cifrados (AES-GCM) e só
// abrem com a senha da turma, digitada uma vez em cada aparelho ou trazida por um link (#turma=...). A senha nunca é
// enviada: a parte depois do # não sai do navegador, e o que fica guardado é a chave dos arquivos.
// A chave dos arquivos é uma só e não muda. O índice traz uma cópia dela para cada senha válida (vaga de 76 bytes: sal,
// iv e a chave cifrada), então senhas e links antigos continuam valendo, e quem já abriu não precisa abrir de novo.
(() => {
  const T = (window.Telepatia = window.Telepatia || {}), LUGAR = 'brains-turma', V = '?v=0.56.0', IT = 600000;
  let key = null, lista = {}, abrindo = null; const ouvintes = new Set();
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const pega = async (nome) => { const r = await fetch('turma/' + nome + V); if (!r.ok) throw new Error('não achei ' + nome); return new Uint8Array(await r.arrayBuffer()); };
  const decifra = (k, dado) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: dado.subarray(0, 12) }, k, dado.subarray(12));
  const VAGA = 76, corpo = (ind) => ind.subarray(4 + ind[3] * VAGA), importa = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['decrypt']);
  const guarda = async (k) => { try { localStorage.setItem(LUGAR, b64(await crypto.subtle.exportKey('raw', k))); } catch (_) { /* sem armazenamento: vale só agora */ } };
  async function usa(k, ind) { ind = ind || await pega('indice.bin'); lista = JSON.parse(new TextDecoder().decode(await decifra(k, corpo(ind)))); key = k; ouvintes.forEach((f) => f()); }
  // tenta a chave em cada vaga; `faz(sal)` devolve a chave que abriria aquela vaga
  async function destranca(ind, faz) { for (let i = 0; i < ind[3]; i++) { const v = ind.subarray(4 + i * VAGA, 4 + (i + 1) * VAGA); try { const k = await importa(await decifra(await faz(v.subarray(0, 16)), v.subarray(16))); await usa(k, ind); await guarda(k); return true; } catch (_) { /* não é desta vaga */ } } return false; }
  const limpa = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  async function abrir(senha) {
    const ind = await pega('indice.bin'), base = await crypto.subtle.importKey('raw', new TextEncoder().encode(limpa(senha)), 'PBKDF2', false, ['deriveKey']);
    return destranca(ind, (sal) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: IT }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']));
  }
  T.turma = {
    abrir, get aberta() { return !!key; }, get lista() { return lista; }, aoAbrir: (f) => { ouvintes.add(f); if (key) f(); },
    e: (id) => /^t\d$/.test(id), pronta: () => abrindo,
    // o que a cabeça ganha de perto (pele em alta e pelos), num arquivo à parte, também cifrado; sem ele fica a cabeça de antes
    async perto(id) { await abrindo; if (!key || !lista[id]) return null; return decifra(key, await pega(id + '-perto.bin')); },
    async cabeca(id) { await abrindo; if (!key || !lista[id]) return null; return decifra(key, await pega(id + '.bin')); },
  };
  // link colado com o app já aberto: destrava na hora, sem recarregar
  addEventListener('hashchange', () => { const h = /[#&]turma=([^&]+)/.exec(location.hash); if (h) { history.replaceState(null, '', location.pathname + location.search); abrir(decodeURIComponent(h[1])).catch(() => {}); } });
  const m = /[#&]turma=([^&]+)/.exec(location.hash); let guardada = null; try { guardada = localStorage.getItem(LUGAR); } catch (_) { /* nada guardado */ }
  if (m) { history.replaceState(null, '', location.pathname + location.search); abrindo = abrir(decodeURIComponent(m[1])).catch(() => false); }
  else if (guardada) abrindo = importa(un(guardada)).then(async (k) => { const ind = await pega('indice.bin'); try { await usa(k, ind); } catch (_) { await destranca(ind, async () => k); } }).catch(() => { /* não abriu: pede a senha */ });      // quem abriu numa versão antiga guardou a chave da senha: ela ainda abre a vaga
  else abrindo = Promise.resolve();
})();
