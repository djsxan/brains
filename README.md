# Brains

Chamadas de voz, vídeo e chat em que cada pessoa pode aparecer como um personagem 3D que copia o rosto dela ao vivo.

**Abrir:** https://djsxan.github.io/brains/ (Chrome ou Edge)

## Como usar

1. Escreva seu nome, escolha como aparecer (você mesmo ou um personagem) e clique em **Entrar**.
2. Você cai no servidor do Brains: a lista de chamadas mostra quem está em cada uma e quem está online fora delas.
3. Clique em **Entrar** numa chamada. Para trocar de personagem durante a chamada, use o botão de máscara ao lado da câmera.

Com um personagem escolhido, a imagem da sua câmera não sai do aparelho: ela só mede o seu rosto, e o que os amigos recebem é o vídeo do personagem.

O servidor é único e aberto: quem abrir o endereço do site entra nele. As chamadas ficam em `js/config.js`.

## Como funciona

- A chamada (voz, vídeo, tela, chat, música) vem do Brainstorm Telepatia: ligação direta entre os aparelhos por WebRTC, com o encontro inicial por servidores MQTT públicos e mensagens cifradas pelo código da sala. Não há servidor próprio.
- `js/presence.js` é a lista de quem está online: cada aparelho anuncia nome, personagem e chamada atual pelos mesmos servidores MQTT.
- `js/avatar.js` é o Face Link: o MediaPipe Face Landmarker mede 52 expressões e a pose da cabeça, esses números movem as expressões de mesmo nome (padrão ARKit) no personagem, e o desenho vira a faixa de vídeo enviada no lugar da câmera.
- `avatars/*.glb`: os personagens. `models/`: o modelo de rastreio. `vendor/`: three.js, MediaPipe Tasks Vision e MQTT.js.
- Sem etapa de build: JavaScript puro. Para rodar localmente, sirva a pasta por HTTP (`python -m http.server`).

Ao publicar uma mudança, troque o valor `brains-0.7.0` no `index.html` e no `version.json` para os navegadores buscarem os arquivos novos.

## Créditos e licenças

- Chamada, chat e áudio: [Brainstorm Telepatia](https://github.com/GuigaToledo/brainstorm-telepatia), de Guiga Toledo, usado com autorização dele.
- [three.js](https://github.com/mrdoob/three.js) 0.188.0 e [MQTT.js](https://github.com/mqttjs/MQTT.js), licença MIT.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.5.0 e o modelo Face Landmarker, do Google, licença Apache 2.0.
- Personagens gerados com o [MPFB / MakeHuman](https://github.com/makehumancommunity/mpfb2); malha, pele, cabelo, roupa e expressões faciais vêm de pacotes da comunidade MakeHuman publicados em CC0.
