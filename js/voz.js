// Tem alguém cantando agora? Quatro vezes por segundo, o último segundo da música vai para uma rede pequena (YAMNet, do
// Google, licença Apache 2.0) que roda num trabalhador à parte, neste aparelho. Só baixa (3 MB) quando alguém dubla uma rádio
// ou um arquivo. Medido em música de verdade: instrumento puro fica quase sempre abaixo de 0,01 e voz cantada, acima de 0,03.
const ABRE = Math.log(0.025), FECHA = Math.log(0.013);
let motor = null, ocupado = 0, som = null; const buf = new Float32Array(16384);
export const voz = {
  aberta: false, nivel: -7, falhou: false,
  // `de` muda quando a música muda: a conta recomeça. `le` copia o som mais recente, a 16 kHz.
  ouve(de, le, now) {
    if (de !== som) { som = de; this.aberta = false; this.nivel = -7; }
    if (!motor && !this.falhou) {
      try { motor = new Worker(new URL('./voz-motor.js?v=0.56.0', import.meta.url)); } catch (_) { this.falhou = true; return false; }
      motor.onerror = () => { this.falhou = true; }; motor.onmessage = ({ data }) => { ocupado = 0; if (data.falhou) { this.falhou = true; this.aberta = false; return; } this.nivel += (Math.log(data.p + 1e-5) - this.nivel) * 0.65; this.aberta = this.nivel > ABRE ? true : this.nivel < FECHA ? false : this.aberta; };
    }
    if (motor && !this.falhou && !ocupado && now - (this.em || 0) > 240) { this.em = now; if (le(buf)) { ocupado = 1; motor.postMessage(buf.slice(16384 - 15600)); } }
    return this.aberta;
  },
};
