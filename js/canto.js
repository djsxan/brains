// Dublagem: a cabeça canta a música que está tocando. Três jeitos, do melhor para o pior:
//   1. som da rádio ou do arquivo, quando o endereço deixa ler o áudio: a boca segue o que sai da caixa
//   2. letra com tempo (LRCLIB, aberto e sem chave): cada linha vira sílabas, e as sílabas viram boca
//   3. sem nada disso: canta de mentira, com frases inventadas a partir do tempo da música
// Tudo é calculado pelo ponto da música, então todos veem a mesma boca. A letra só serve para o tempo e a forma da
// boca: não aparece na tela, não é guardada nem enviada.
import { ouvir, calada } from './rosto.js?v=0.34.0';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), suave = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const acaso = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };       // sorteio que dá o mesmo resultado em todos os aparelhos

// ---------- texto vira sílabas ----------
const VOGAL = { a: [1, 0, 0.1], e: [0.6, 0, 0.65], i: [0.2, 0, 1], y: [0.2, 0, 1], o: [0.65, 0.8, 0], u: [0.18, 1, 0] };
export function silabas(texto) {
  const s = texto.toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ee|ea(?=[^o])/g, 'i').replace(/oo/g, 'u').replace(/ou/g, 'o').replace(/([^aeiou\s])e\b(?=\s|$)/g, (m, c, i, t) => (/[aeiou]/.test(t.slice(Math.max(0, i - 2), i)) && /\b(the|you|love|and|me|my|time|like|make|take)\b/.test(t) ? c : m));
  const out = [], re = /([^aeiouy\s]*)([aeiouy]+)|(\s+)/g; let m, palavra = true;
  while ((m = re.exec(s))) {
    if (m[3]) { palavra = true; continue; }
    const c = m[1].replace(/[^a-z]/g, ''), vs = m[2], v = vs.length > 1 && vs[0] === 'u' && /[qg]$/.test(c) ? vs[1] : vs[0], u = c.slice(-2);
    out.push({ v: VOGAL[v] || VOGAL.a, c: /[pbm]$/.test(c) ? 'fech' : /[fv]$/.test(c) ? 'fv' : /(s|z|x|j|ch|sh)$/.test(u) || (/c$/.test(c) && /[ei]/.test(v)) ? 'sib' : '', p: palavra, peso: vs.length > 1 ? 1.25 : 1 }); palavra = false;
  }
  if (!out.length && /\S/.test(texto.replace(/[♪♫.\s-]/g, ''))) for (let i = 0; i < Math.min(24, texto.trim().length); i++) out.push({ v: Object.values(VOGAL)[Math.floor(acaso(texto.charCodeAt(i % texto.length) + i) * 6)], c: '', p: i % 3 === 0, peso: 1 });      // outros alfabetos
  return out;
}
// Linhas com tempo → frases com cada sílaba no seu lugar. A última sílaba segura até perto da próxima linha.
export function frases(lrc) {
  const L = []; for (const l of String(lrc).split('\n')) { const t = [...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], txt = l.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim(); for (const m of t) L.push([Number(m[1]) * 60 + Number(m[2]), txt]); }
  L.sort((a, b) => a[0] - b[0]); const out = [];
  L.forEach(([t, txt], i) => {
    const s = silabas(txt); if (!s.length) return; const vao = Math.max(0.4, (i + 1 < L.length ? L[i + 1][0] : t + 6) - t), dur = Math.min(vao * 0.94, s.length * 0.36 + 0.9), segura = Math.min(1.6, Math.max(0.25, dur - s.length * 0.24));
    const soma = s.reduce((a, q) => a + q.peso, 0), unid = (dur - segura) / soma; let at = t; const lista = s.map((q, k) => { const d = q.peso * unid + (k === s.length - 1 ? segura : 0), r = { ...q, t: at, d }; at += d; return r; });
    out.push({ t, fim: at, s: lista, n: i });
  });
  return out;
}
// Sem letra: blocos de 4 segundos, cada um com uma frase inventada e uma pausa.
function inventada(t) {
  const k = Math.floor(t / 4), T = k * 4, r = (j) => acaso(k * 13 + j); if (k % 8 === 7) return null;
  const n = 5 + Math.floor(r(1) * 6), at0 = T + 0.15 + r(2) * 0.3, V = Object.values(VOGAL), s = []; let at = at0;
  for (let i = 0; i < n; i++) { const d = i === n - 1 ? Math.max(0.5, T + 3.4 - at) : 0.2 + r(10 + i) * 0.16, c = r(30 + i); s.push({ v: V[Math.floor(r(50 + i) * 6)], c: c < 0.25 ? 'fech' : c < 0.4 ? 'sib' : c < 0.48 ? 'fv' : '', p: i % 2 === 0, t: at, d }); at += d; }
  return { t: at0, fim: at, s, n: k };
}

// ---------- a letra ----------
const limpa = (t) => t.replace(/\((?:[^)]*(?:official|oficial|video|v[ií]deo|audio|[aá]udio|lyric|letra|clipe|hd|4k|remaster|ao vivo|live|visualizer|prod)[^)]*)\)|\[[^\]]*\]/gi, ' ').replace(/\b(official (music )?video|clipe oficial|lyrics?|letra|legendado|hd|4k)\b/gi, ' ').replace(/\b(ft|feat|part)\.?\s.*$/i, ' ').replace(/\|.*$/, ' ').replace(/ - topic/i, '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
const guardadas = new Map();
async function busca(titulo, autor, dur) {
  const t = limpa(titulo), a = limpa(autor || '').replace(/VEVO$/i, ''), pedidos = [t]; if (a && !t.toLowerCase().includes(a.toLowerCase())) pedidos.unshift(a + ' ' + t); if (/ - /.test(t)) pedidos.push(t.split(' - ').slice(0, 2).join(' '));
  for (const q of pedidos) {
    const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ q }), { signal: AbortSignal.timeout(9000) }); if (!r.ok) continue;
    const l = (await r.json()).filter((x) => x && x.syncedLyrics && !x.instrumental); if (!l.length) continue;
    if (dur) l.sort((x, y) => Math.abs(x.duration - dur) - Math.abs(y.duration - dur));
    return { f: frases(l[0].syncedLyrics), folga: dur ? Math.abs(l[0].duration - dur) : 0 };
  }
  return null;
}

// ---------- o cantor ----------
const orelha = {}; let media = 0.02, ultimo = null, ultimoEm = 0;
export const canto = {
  modo: '',                                                  // 'som', 'letra' ou 'inventada': o app mostra qual está valendo
  // Uma vez por quadro. Devolve { v, forca, longa, frase, inicio } ou null quando não há música.
  agora(now) {
    if (now === ultimoEm) return ultimo; ultimoEm = now;
    const m = window.Telepatia.music && window.Telepatia.music.relogio ? window.Telepatia.music.relogio() : null; if (!m) { this.modo = ''; return (ultimo = null); }
    return (ultimo = this.doSom(m, now) || this.daLetra(m, now));
  },
  doSom(m, now) {
    if (!m.onda) return null; const w = m.onda(); if (!w) return null;
    let s = 0; const L = w.length; for (let i = L - 900; i < L; i++) s += w[i] * w[i]; const rms = Math.sqrt(s / 900);
    if (rms > 1e-4) this.somEm = now; if (now - (this.somEm || -1e9) > 2500) return null;      // o navegador entrega silêncio quando a emissora não libera
    this.modo = 'som'; media += (rms - media) * (rms > media ? 0.03 : 0.012);
    ouvir(orelha, w, m.taxa, now); const forca = clamp((rms / (media + 1e-5) - 0.5) * 1.25), abre = orelha.abre = (orelha.abre || 0) + (forca - (orelha.abre || 0)) * 0.6;
    orelha.cheia = abre > 0.55 ? (orelha.cheia || now) : 0;
    return { v: orelha.v || calada(), forca: abre, longa: orelha.cheia ? clamp((now - orelha.cheia - 260) / 500) : 0, frase: Math.floor(now / 5200), inicio: 9 };
  },
  daLetra(m, now) {
    let F = null; if (m.t !== null && m.titulo && m.kind !== 'radio') {
      const g = guardadas.get(m.key); if (!g && m.dur !== undefined) { const novo = { em: now }; guardadas.set(m.key, novo); busca(m.titulo, m.autor, m.dur).then((r) => { novo.r = r; }, () => { novo.r = null; }); } else if (g && g.r && g.r.folga < 12) F = g.r.f;
    }
    const t = m.t === null ? Date.now() / 1000 % 86400 : m.t; let fr = null;
    if (F) { this.modo = 'letra'; for (const f of F) if (f.t <= t + 0.05) fr = f; else break; if (fr && t > fr.fim + 0.12) fr = null; } else { this.modo = 'inventada'; fr = inventada(t); if (fr && (t < fr.t || t > fr.fim + 0.12)) fr = null; }
    if (!fr) return { v: calada(), forca: 0, longa: 0, frase: Math.floor(t / 4), inicio: 9, pausa: true };
    let i = fr.s.length - 1; while (i > 0 && fr.s[i].t > t + 0.03) i--; const q = fr.s[i], x = t + 0.03 - q.t, v = calada(), ataque = Math.min(0.085, q.d * 0.4), c = q.c ? 1 - suave((x - ataque * 0.5) / ataque) : 0;
    v.ab = q.v[0]; v.arr = q.v[1]; v.est = q.v[2]; if (q.c) v[q.c] = c * (q.c === 'fech' ? 1 : 0.8);
    const solta = suave((q.d - x) / Math.min(0.14, q.d * 0.35)), longa = clamp((x - 0.32) / 0.35) * (q.d > 0.55 ? 1 : 0);
    return { v, forca: Math.max(0.22, solta) * (0.75 + 0.25 * (q.p ? 1 : 0.6)) * (1 - c * 0.75), longa: longa * solta, frase: fr.n, inicio: t - fr.t };
  },
};
