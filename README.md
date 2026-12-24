# Brains

Chamadas em que cada pessoa aparece como um personagem 3D que copia o rosto dela ao vivo.

Este repositório guarda, por enquanto, o **protótipo do Face Link**: uma página em que a câmera move as expressões e a cabeça de um personagem. Ainda não é uma chamada: cada pessoa vê só o próprio personagem.

## Testar

Abra a página publicada no GitHub Pages em Chrome ou Edge, clique em **Ligar a câmera** e permita o acesso. Sem câmera, o personagem fica em modo demonstração.

A imagem da câmera não sai do aparelho: o rastreio facial roda no navegador.

## Como funciona

- `index.html` e `app.js`: a página e a lógica (JavaScript puro, sem etapa de build).
- `models/face_landmarker.task`: modelo do MediaPipe Face Landmarker, que mede 52 expressões e a pose da cabeça.
- `avatars/*.glb`: cinco personagens com as mesmas 52 expressões (padrão ARKit). Cada medida da câmera move a expressão de mesmo nome.
- `vendor/`: three.js e MediaPipe Tasks Vision, copiados dos pacotes oficiais do npm.

Para rodar localmente, sirva a pasta por HTTP, por exemplo `python -m http.server`, e abra `http://localhost:8000`.

## Créditos e licenças

- [three.js](https://github.com/mrdoob/three.js) 0.188.0, licença MIT.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.5.0 e o modelo Face Landmarker, do Google, licença Apache 2.0.
- Personagem gerado com o [MPFB / MakeHuman](https://github.com/makehumancommunity/mpfb2); malha, pele, cabelo, roupa e expressões faciais vêm de pacotes da comunidade MakeHuman publicados em CC0.
