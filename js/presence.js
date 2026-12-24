// Presença no servidor: quem está online e em qual chamada.
// Cada aparelho anuncia, a cada poucos segundos, nome, personagem e chamada atual, pelos mesmos
// servidores de encontro (MQTT) da chamada. Ninguém precisa estar na mesma chamada para se ver na lista.
(() => {
  const T = (window.Telepatia = window.Telepatia || {});
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const BEAT = 8000;    // intervalo entre anúncios
  const STALE = 26000;  // sem anúncio por esse tempo, a pessoa sai da lista
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

  class Presence {
    constructor(code, onChange) {
      this.code = code;
      this.onChange = onChange;
      this.id = randomId();
      this.me = { name: '', avatar: '', call: '' };
      this.people = new Map();
      this.clients = [];
      this.closed = false;
      this.lastBeat = 0;
    }

    async start(me) {
      Object.assign(this.me, me);
      const { topic, key } = await T.deriveRoom(this.code);
      if (this.closed) return;
      this.topic = topic + '/presenca';
      this.key = key;
      T.BROKERS.forEach((url) => {
        const client = mqtt.connect(url, { clientId: 'bp_' + randomId(), clean: true, reconnectPeriod: 2000, connectTimeout: 10000, keepalive: 20 });
        client.on('connect', () => client.subscribe(this.topic, { qos: 0 }, (err) => { if (!err && !this.closed) this._beat(); }));
        client.on('message', (_, payload) => this._receive(payload));
        client.on('error', () => { /* o próximo servidor cobre */ });
        this.clients.push(client);
      });
      this.timer = setInterval(() => { this._beat(); this._sweep(); }, BEAT);
    }

    set(patch) {
      Object.assign(this.me, patch);
      this._beat();
      this.onChange();
    }

    // Todos os online, comigo primeiro.
    list() {
      const others = [...this.people.values()].sort((a, b) => a.name.localeCompare(b.name));
      return [{ id: this.id, name: this.me.name, avatar: this.me.avatar, call: this.me.call, me: true }, ...others];
    }

    async _beat(gone) {
      if (!this.key) return;
      this.lastBeat = Date.now();
      const body = { id: this.id, n: this.me.name, a: this.me.avatar, c: this.me.call, gone: gone ? 1 : 0 };
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify(body))));
      const packet = new Uint8Array(iv.length + data.length);
      packet.set(iv);
      packet.set(data, iv.length);
      this.clients.filter((c) => c.connected).forEach((c) => c.publish(this.topic, packet, { qos: 0 }));
    }

    async _receive(payload) {
      let msg;
      try {
        const bytes = new Uint8Array(payload);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, this.key, bytes.slice(12));
        msg = JSON.parse(dec.decode(plain));
      } catch (_) {
        return; // não é deste servidor
      }
      if (this.closed || !msg || typeof msg.id !== 'string' || msg.id === this.id) return;
      if (msg.gone) {
        if (this.people.delete(msg.id)) this.onChange();
        return;
      }
      const fresh = !this.people.has(msg.id);
      const next = { id: msg.id, name: String(msg.n || 'Convidado').slice(0, 32), avatar: String(msg.a || ''), call: String(msg.c || ''), seen: Date.now() };
      const old = this.people.get(msg.id);
      this.people.set(msg.id, next);
      if (fresh || old.name !== next.name || old.avatar !== next.avatar || old.call !== next.call) this.onChange();
      // Quem acabou de chegar me vê logo, sem esperar o próximo anúncio.
      if (fresh && Date.now() - this.lastBeat > 1000) this._beat();
    }

    _sweep() {
      const limit = Date.now() - STALE;
      let changed = false;
      this.people.forEach((p, id) => { if (p.seen < limit) { this.people.delete(id); changed = true; } });
      if (changed) this.onChange();
    }

    stop() {
      if (this.closed) return;
      clearInterval(this.timer);
      const clients = this.clients;
      // Avisa que saiu antes de fechar as ligações.
      this._beat(true).finally(() => setTimeout(() => clients.forEach((c) => c.end(true)), 400));
      this.closed = true;
    }
  }

  T.Presence = Presence;
})();
