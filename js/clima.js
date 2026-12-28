// Os climas da sala. Cada um é uma luz só, contada em todo lugar ao mesmo tempo: na cidade da janela, no sol que cai no
// balcão, no que o latão e o vidro refletem, na água dos potes e no acabamento da imagem. Em cada clima uma fonte manda e
// as outras obedecem. É esta folha de números que decide; nenhuma luz a mais é criada, então trocar de clima não pesa.
import * as THREE from '../vendor/three.module.js';

export const CLIMAS = {
  // fim de tarde: o sol baixo entra de lado e desenha o caixilho no balcão; a sombra é fria, da cor do céu
  dourado: {
    cidade: { alto: [0.10, 0.22, 0.52], baixo: [0.88, 0.60, 0.42], nevoa: [0.36, 0.40, 0.52], sol: [1.08, 0.97, 0.92], forca: 1, dens: 950, foco: 1, carro: 1 },
    sol: { pos: [-4.1, 1.75, 2.3], cor: [1, 0.66, 0.34], k: 230, macio: 4, baixo: 0.42, abre: 0.42 }, hemi: { k: 0.12, ceu: [0.62, 0.78, 1], chao: [0.12, 0.08, 0.06] },
    frente: { k: 0.24, cor: [1, 0.86, 0.70] }, enche: { k: 0.10, cor: [0.62, 0.78, 1], pos: [3, 0.6, 4] }, contra: { k: 6.2, cor: [1, 0.66, 0.36], pos: [-2.6, 2.0, -4] },
    fachos: 0.12, fachoCor: [1, 0.66, 0.34], ambiente: 0.34, agua: 0.85, poca: 0.8, caustica: 1.5, neon: 1, parede: 0.8, mesa: 0.7, fita: 0.45, vidro: { borda: [1, 0.80, 0.56], k: 0.5, sala: 1.6, ceu: [0.80, 0.66, 0.54] },
    tom: { frio: [0.84, 1.0, 1.12], quente: [1.07, 1.0, 0.90], contraste: 1.18, cor: 1.10, luz: 1.0, vinheta: 0.62, brilho: 0.5 },
    sala: { fundo: [0x18222a, 0.5], janela: [0xffc890, 1.9], teto: [0xffd9a8, 6], lados: [[0x7fa8d8, 2.2], [0xff9a50, 7]], cidade: [0xf0a868, 2.0] },
  },
  // manhã nublada: o céu inteiro é a lâmpada; quase não há sombra dura, a cor é a de verdade e o contraste é baixo
  nublada: {
    cidade: { alto: [0.50, 0.55, 0.61], baixo: [0.66, 0.70, 0.74], nevoa: [0.52, 0.565, 0.61], sol: [1.06, 1.08, 1.12], forca: 1.06, dens: 760, foco: 1, carro: 1 },
    sol: { pos: [-2.6, 3.0, 2.8], cor: [0.90, 0.95, 1], k: 34, macio: 9, baixo: 0.1, abre: 0.3 }, hemi: { k: 0.33, ceu: [0.88, 0.95, 1], chao: [0.16, 0.16, 0.17] },
    frente: { k: 0.38, cor: [0.95, 0.97, 1] }, enche: { k: 0.24, cor: [0.90, 0.95, 1], pos: [3, 0.6, 4] }, contra: { k: 2.6, cor: [0.86, 0.93, 1], pos: [1.2, 3.2, -4] },
    fachos: 0, fachoCor: [0.9, 0.95, 1], ambiente: 0.5, agua: 0.7, poca: 0.6, caustica: 0.14, neon: 0.9, parede: 0.55, mesa: 0.75, fita: 0.5, vidro: { borda: [0.88, 0.94, 1], k: 0.34, sala: 1.7, ceu: [0.78, 0.84, 0.90] },
    tom: { frio: [0.94, 1.0, 1.05], quente: [1.0, 1.0, 1.0], contraste: 1.08, cor: 1.0, luz: 1.0, vinheta: 0.48, brilho: 0.36 },
    sala: { fundo: [0x2a3036, 0.8], janela: [0xe4eef8, 1.2], teto: [0xfff0da, 3.5], lados: [[0xcfe0f0, 2.6], [0xd8e0e8, 1.8]], cidade: [0xc4d2de, 2.4] },
  },
  // noite: lá fora só as janelas; aqui dentro mandam a água dos potes, por baixo, e o neon, por cima e por trás
  noite: {
    cidade: { alto: [0.012, 0.022, 0.065], baixo: [0.115, 0.085, 0.135], nevoa: [0.045, 0.050, 0.095], sol: [1.04, 0.86, 0.74], forca: 1.05, dens: 1300, foco: 1.5, carro: 0.10 },
    sol: { pos: [-3.2, 2.6, 2.4], cor: [0.42, 0.58, 1], k: 16, macio: 7, baixo: 0, abre: 0.1 }, hemi: { k: 0.05, ceu: [0.45, 0.60, 1], chao: [0.10, 0.30, 0.32] },
    frente: { k: 0.10, cor: [1, 0.72, 0.46] }, enche: { k: 0.55, cor: [0.30, 0.86, 0.90], pos: [0.4, -3.2, 2.2] }, contra: { k: 2.6, cor: [1, 0.46, 0.24], pos: [0.2, 3.0, -2.2] },
    fachos: 0, fachoCor: [0.5, 0.6, 1], ambiente: 0.16, agua: 1.25, poca: 3.4, caustica: 0.06, neon: 1.4, parede: 1.25, mesa: 0.85, fita: 0.55, vidro: { borda: [1, 0.55, 0.34], k: 0.42, sala: 1.8, ceu: [0.24, 0.34, 0.46] },
    tom: { frio: [0.86, 1.0, 1.14], quente: [1.05, 1.0, 0.93], contraste: 1.12, cor: 1.08, luz: 1.08, vinheta: 0.66, brilho: 0.66 },
    sala: { fundo: [0x0a1220, 0.4], janela: [0x31486e, 0.9], teto: [0xffb870, 2.6], lados: [[0x3fc8d0, 1.6], [0xff8a48, 2.4]], cidade: [0x4a4058, 0.8] },
  },
};
export const NOMES = { dourado: 'Fim de tarde', nublada: 'Manhã nublada', noite: 'Noite' };
// Sozinha, a sala acompanha o relógio de quem assiste: nublada de manhã, dourada depois. A noite só vem quando alguém pede.
export const climaDaHora = (h) => (h > 5 && h < 11 ? 'nublada' : 'dourado');

// Passa aos poucos de um clima para outro: mistura número por número (a parte `sala`, que vira reflexo, troca de uma vez).
export const copia = (c) => JSON.parse(JSON.stringify(c));
export function mistura(a, b, k) { for (const n in b) { if (n === 'sala') continue; if (typeof b[n] === 'number') a[n] = (a[n] === undefined ? b[n] : a[n] + (b[n] - a[n]) * k); else if (a[n]) mistura(a[n], b[n], k); else a[n] = copia(b[n]); } return a; }

// O que a sala reflete: caixas de luz em volta (janela atrás da câmera, luminárias, um lado frio, outro quente, a cidade ao
// fundo). A mesma textura serve de reflexo para os metais e de claridade geral para tudo, e é reaproveitada na troca.
export function criaReflexo(renderer) {
  const cubo = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cuboV = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), olhoV = new THREE.CubeCamera(0.1, 60, cuboV), olho = new THREE.CubeCamera(0.1, 60, cubo), pm = new THREE.PMREMGenerator(renderer); let alvo = null;
  return {
    get textura() { return alvo && alvo.texture; },
    get vidro() { return cuboV.texture; },
    pinta(sala) {
      const s = new THREE.Scene(), caixa = ([cor, k], x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false })); m.position.set(x, y, z); s.add(m); }, [teto, tk] = sala.teto;
      caixa(sala.fundo, 0, 0, 0, 20, 12, 20); caixa([0x3a2010, sala.fundo[1] * 1.2], 0, -5.8, 0, 19, 0.2, 19);
      for (const x of [-4.6, -1.55, 1.55, 4.6]) caixa(sala.janela, x, 4.6, 9.4, 2.3, 1.1, 0.1);
      caixa([teto, tk * 1.6], 0, 5.6, 4.6, 13, 0.1, 0.4); caixa([teto, tk], 0, 5.6, 2, 9, 0.1, 0.3);
      caixa(sala.lados[0], -9.6, 0.8, 1, 0.1, 5, 1.6); caixa(sala.lados[1], 9.6, 0.4, 2, 0.1, 4, 1.2); caixa(sala.cidade, 0, 1.6, -9.6, 17, 6.5, 0.1);
      const antes = renderer.getRenderTarget(), tom = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; olho.update(renderer, s); alvo = pm.fromCubemap(cubo.texture, alvo); 
      // só o vidro vê a janela alta da parede de trás da sala, com o caixilho; no latão ela seria um borrão a mais
      const V = [sala.janela[0], sala.janela[1] * 1.1]; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) caixa(V, -9.0 + i * 1.5, -1.9 + j * 1.75, 9.3, 1.3, 1.55, 0.1);
      olhoV.update(renderer, s); renderer.toneMapping = tom; renderer.setRenderTarget(antes);
      s.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); return alvo.texture;
    },
    solta() { cubo.dispose(); cuboV.dispose(); pm.dispose(); if (alvo) alvo.dispose(); alvo = null; },
  };
}
