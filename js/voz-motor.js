// Trabalhador da rede de voz: recebe um segundo de som e devolve quanto há de voz humana (cantada ou falada) nele.
/* global self, WebAssembly */
const pronto = (async () => {
  const v = self.location.search, [w, b] = await Promise.all(['../models/voz.wasm', '../models/voz.bin'].map((u) => fetch(u + v).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); })));
  const { instance } = await WebAssembly.instantiate(w, { env: { js_log: Math.log, js_cos: Math.cos } }), E = instance.exports; new Uint8Array(E.memory.buffer).set(new Uint8Array(b), E.pesos()); return E;
})();
pronto.catch(() => self.postMessage({ falhou: true }));
self.onmessage = async (e) => { try { const E = await pronto; new Float32Array(E.memory.buffer, E.entrada(), 15600).set(e.data); E.roda(); let p = 0; for (const n of new Float32Array(E.memory.buffer, E.saida(), 14)) p += 1 / (1 + Math.exp(-n)); self.postMessage({ p }); } catch (_) { self.postMessage({ falhou: true }); } };
