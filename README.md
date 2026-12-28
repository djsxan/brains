# Brains

Chamadas de voz em que cada pessoa é uma cabeça num pote, numa estante dentro de uma rádio pirata do futuro. A boca de cada cabeça segue a voz da pessoa; a câmera, se ligada, move a cabeça e os olhos. Dá para transformar a conversa num programa de TV, com cortes de câmera, vinhetas e intervalo.

**Abrir:** https://djsxan.github.io/brains/ (Chrome ou Edge)

## Como usar

1. Escreva seu nome na plaquinha do seu pote, escolha a cabeça pelas setas e clique em **Entrar**. Fora da chamada você continua vendo a prateleira, sem som.
2. O botão de paleta abre o **camarim**: cor de pele e de cabelo, óculos, chapéu, fone e bigode. **Sortear** monta um visual ao acaso.
3. O painel na frente do balcão tem tudo: no centro, o botão vermelho do programa (o mostrador é o relógio e os raios em volta são os efeitos de som); dos lados, arquivos, chat, tela e música. No pé dele ficam microfone, fone, câmera, caretas, camarim e **Sair**. Enter também abre o chat, e o **?** mostra a ajuda.
4. O botão vermelho da mesa de som põe o **programa no ar** para todos: a câmera passa a cortar sozinha, os botões coloridos (ou as teclas 1 a 0) disparam efeitos, e o botão amarelo abre o intervalo.

A imagem da sua câmera nunca sai do aparelho: ela só mede o rosto, e o que os amigos recebem são alguns números (giro da cabeça, olhos, sobrancelhas).

Quem sai continua na prateleira, dormindo. O pote junta poeira depois de 3 dias e a água amarela depois de 30. Para tirar um pote, passe o mouse na plaquinha e clique no ×.

## Como funciona

- A chamada (voz, tela, chat, música) vem do Brainstorm Telepatia: ligação direta entre os aparelhos por WebRTC, com o encontro inicial por servidores MQTT públicos e mensagens cifradas. Não há servidor próprio.
- `js/presence.js`: quem está na chamada e quem está falando, para a prateleira aparecer também na tela de entrada.
- `js/cena.js`: a cena. Potes, cabeças (a boca vem do som de cada pessoa, medido no próprio aparelho), objetos da bancada, arrumação das prateleiras, o diretor de cortes do programa e a leitura do rosto pela câmera (MediaPipe Face Landmarker).
- Expressões (`js/rosto.js`): as formas seguem as combinações do FACS (raiva com o olho arregalado sob a sobrancelha baixa, medo com a sobrancelha erguida e franzida, tristeza com as sobrancelhas juntas); o sorriso espontâneo abre em cerca de meio segundo e desmancha devagar; reação involuntária sai simétrica e a de propósito, torta; antes de arregalar o olho pisca. Piscadas: mais frequentes em conversa, nas deixas de quem fala, junto das grandes mudanças de olhar, e lentas com aceno em fala comprida.
- `js/mobilia.js`: o balcão com frente canelada e o posto de embarque: fora da chamada, os botões de entrar, trocar de cabeça e camarim e o nome são pílulas de vidro penduradas na estante dos ausentes, com letras em relevo. O HTML correspondente continua, invisível, para teclado e leitor de tela.
- `js/caos.js`: o modo caos do programa (opcional, ligado na mesa de som). O cenário quebra e se conserta, a direção erra de propósito, há interrupções sem explicação, imagem de fita e sabotagens que o anfitrião dispara. As interrupções saem do relógio, para todos verem a mesma coisa.
- `js/painel.js`: o painel de comando na frente do balcão. No centro, o mostrador do programa (relógio de verdade, botão vermelho, dez raios que são as teclas de efeito e um anel que segue a voz); dos lados, arquivos, chat, tela e música. Tem três formatos: sala deitada, tela em pé e um baixo para quando a TV toma o meio. Os objetos de `objetos.js` continuam para o chat ampliado e a TV grande.
- `js/mobilia.js` (`regua`): a régua de comando da chamada, com as minhas teclas (microfone, som, câmera, caretas, camarim, sair) em 3D. Os botões em HTML continuam no documento para teclado e leitor de tela, e reaparecem se a régua sair de vista e durante o programa.
- Luz (`js/cena.js`, bloco "Jogo de luz"): luz geral baixa, sol lateral com a sombra do caixilho (é ele que faz as sombras), contraluz, luminária da mesa e um facho que acompanha quem fala. Em `js/estudio.js` ficam os fachos de sol no ar e as arandelas, cuja luz é pintada num mapa da parede. No modo leve a luz geral sobe e os refletores apagam.
- `js/cidade.js` e `cidade/`: a cidade da janela, desenho próprio, retrofuturo de dia claro com torres art déco coloridas. O modelo foi renderizado fora do app (Blender/Cycles) em duas imagens: a luz do dia e a profundidade. Um shader dá a cor da hora (manhã, dia e um dourado que fica a noite toda), põe neblina e paralaxe, e o trânsito em camadas passa por trás dos prédios. Celular usa a versão `-leve`.
- `js/estudio.js`: a sala, uma rádio pirata do futuro. Parede de painéis azul-petróleo com faixa laranja e tubulação, janela de caixilho déco para a cidade de `cidade.js`, espuma acústica, letreiro NO AR, microfone de locutor e um bastidor de som dos anos 80/90; os LEDs seguem a voz e as fitas giram com a música. A floresta de `cenario.js` continua no código, mas não é mais desenhada.
- `js/cenario.js`: o que dá o clima. A floresta é um vale em 3D (rio em degraus, árvores, paredões, vaga-lumes) filmado pela mesma câmera numa imagem pequena e desfocado, e segue a hora do dia de quem assiste. Também ficam aqui o líquido e o vidro dos potes, o letreiro de neon, as plantas e o acabamento da imagem (brilho, cor, grão).
- O tempo lá fora também muda: em alguns períodos chove, com gotas escorrendo no vidro. Sai da data e da hora, então todos veem o mesmo. No console, `Telepatia.cena.debug.rain = 1` força a chuva e `debug.hour = 21` força a hora.
- `js/rosto.js`: o rosto. Formas da boca tiradas da voz (ressonâncias F1 e F2, lábios fechados, chiado), leitura da câmera com ajuste ao neutro de cada pessoa, emoções, molas e formas extras esculpidas em qualquer cabeça.
- Debate (no programa): um tema, um tempo igual para cada pessoa com cronômetro e gongo, votação e vencedor. Tudo sai do relógio, então os aparelhos ficam iguais sem servidor. Quem põe o programa no ar é o apresentador e abre a vinheta.
- Caixa de arquivos: a gaveta do painel guarda tudo o que a turma manda (até 100 MB por arquivo, direto entre os computadores). Arrastar um arquivo para a janela manda para a caixa.
- A conversa (em `js/cena.js`): quem fala olha para as pessoas, quem ouve responde nas pausas e com medida, o silêncio comprido e o atropelo têm reação, e cada personagem tem o seu temperamento (`JEITO`, em `js/rosto.js`).
- `js/canto.js`: a dublagem da música (pelo som da rádio, pela letra com tempo ou de improviso).
- `js/sons.js`: vinhetas e efeitos do programa, feitos por síntese. Não há arquivo de som.
- `avatars/*.glb`: as cabeças. `models/`: o modelo de rastreio do rosto. `vendor/`: three.js, MediaPipe Tasks Vision e MQTT.js.
- Sem etapa de build: JavaScript puro. Para rodar localmente, sirva a pasta por HTTP (`python -m http.server`).

A imagem se ajusta sozinha à máquina: se os quadros por segundo caem, a cena reduz primeiro a suavização e depois desliga ela, o brilho e as sombras, e lembra da escolha. Para voltar ao máximo, rode `Telepatia.cena.setQuality(2)` no console.

O painel da mesa (`js/painel.js`) é uma casca curva única, com cordões de latão, vidros abaulados e as teclas da chamada embutidas. O metal e o esmalte refletem uma salinha escura só deles (`criaReflexo`, em `js/cenario.js`): com a sala clara genérica, o latão parecia tinta amarela.

Materiais e imagem: `js/materia.js` traz a nogueira (veio, poros e verniz) e o desgaste (marcas de dedo e riscos no brilho de metais, lacas e esmaltes), com três texturas pequenas em `texturas/`, geradas por programa. A cidade e os carros (`cidade/{dourado,nublada,noite}.webp`, `cidade/carros.webp`) são renders do Blender/Cycles feitos para este app; o fundo tem desfoque de lente. Em **Configurações > Imagem da sala** há quatro níveis (Leve, Média, Alta e Ultra) e duas opções à parte: a sombra de contato (`Contato`, em `js/cenario.js`; automática a partir da Alta) e o reflexo dos potes no balcão (`espelha`, em `js/cena.js`; automático só na Ultra, porque desenha a sala duas vezes). No Leve ficam desligados o verniz, o desgaste e o desfoque.

Dublagem (`js/canto.js`): a boca só abre quando há voz. Em rádio e arquivo de áudio, uma rede pequena reconhece canto no meio dos instrumentos (`js/voz.js` e `js/voz-motor.js`; pesos do [YAMNet](https://github.com/tensorflow/models/tree/master/research/audioset/yamnet), do Google, licença Apache 2.0, em `models/voz.bin`; motor próprio em C, em `ferramentas/voz/`). Em YouTube e afins, o navegador não deixa ouvir o som, e quem manda é a letra com tempo do LRCLIB. Sem som e sem letra, a cabeça só acompanha o ritmo.

Lugares e menus: o anfitrião (quem abriu o programa ou, fora dele, quem está há mais tempo na chamada; `anfitriao`, em `js/app.js`) fica num púlpito separado dos convidados (`pulpito`, em `js/mobilia.js`). Quem está fora fica numa estante que desce até o chão. A mesa de som (`mesaDeSom`, em `js/estudio.js`) tem um canal por pessoa. Todos os comandos da chamada são teclas do painel; no celular e com a tela no meio elas formam uma placa própria. Os menus de arquivos, tela e música abrem em cima do instrumento deles (`ancora`, em `js/app.js`; estilo `.placa`, em `tema.css`), e os rostinhos das caretas são desenho próprio.

Ao publicar uma mudança, troque o valor `brains-0.57.0` no `index.html` e no `version.json` (e o `?v=` do `cenario.js` dentro de `js/cena.js`) para os navegadores buscarem os arquivos novos.

## Créditos e licenças

- Chamada, chat e áudio: [Brainstorm Telepatia](https://github.com/GuigaToledo/brainstorm-telepatia), de Guiga Toledo, usado com autorização dele.
- [three.js](https://github.com/mrdoob/three.js) 0.188.0 e [MQTT.js](https://github.com/mqttjs/MQTT.js), licença MIT.
- Abertura e "voltamos" (`sons/`): temas originais, compostos para o Brains e gravados com instrumentos em domínio público (CC0): [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) (trompetes, trombones, piano), [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums), e Meatbass, Weresax e Bear Sax, da [Karoryfer](https://github.com/sfzinstruments).
- Letreiro do Brainshow (`fontes/`): [Yellowtail](https://fonts.google.com/specimen/Yellowtail), licença Apache 2.0, e [Bebas Neue](https://fonts.google.com/specimen/Bebas+Neue), licença SIL OFL 1.1.
- Letra da interface (`fontes/jost.woff2`): [Jost](https://fonts.google.com/specimen/Jost), licença SIL OFL 1.1.
- Dublagem: o tempo das letras vem do [LRCLIB](https://lrclib.net), aberto e sem chave. A letra não é exibida nem guardada.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.5.0 e o modelo Face Landmarker, do Google, licença Apache 2.0.
- Personagens gerados com o [MPFB / MakeHuman](https://github.com/makehumancommunity/mpfb2); malha, pele, cabelo, roupa e expressões faciais vêm de pacotes da comunidade MakeHuman publicados em CC0.

## Cabeças da turma

`turma/` guarda cabeças de pessoas reais, cifradas (AES-GCM, chave derivada da senha com PBKDF2). Sem a senha da turma aparecem como a cabeça comum. `js/turma.js` abre com a senha digitada no camarim ou pelo link `#turma=senha`. A senha, as fotos e os modelos abertos não ficam neste repositório. A malha e a pele de base são do MakeHuman (CC0).

Luz da sala: `js/clima.js` guarda os três climas (fim de tarde, manhã nublada, noite). Cada um é uma folha de números que manda na cidade, no sol, nos reflexos, na água dos potes e no acabamento da imagem. A cidade tem uma imagem por clima em `cidade/`, e só a do clima escolhido é baixada. A escolha fica em Voz e vídeo > Imagem da sala > Luz da sala.

Potes: a água é uma lente (`FUNDO_FS`, em `js/cenario.js`). `fotografaSala` (em `js/cena.js`) desenha a sala vazia em meia resolução, e cada pote entorta essa imagem com a conta da refração em um cilindro. O vidro reflete a sala do clima escolhido (`js/clima.js`), com a posição de cada pote levada em conta, e `POCA_FS` pinta no balcão a luz que a água deixa. No Leve o fundo não entorta; dá para ligar ou desligar em Imagem da sala > Água dos potes.

Cabeças de perto: `js/pele.js` cuida da pele (relevo, poro, brilho desigual e luz que atravessa as partes finas), do olho (a córnea reflete a sala) e do cabelo (fios soltos por cima da malha, menos deles quanto mais longe). Vale para as oito cabeças do elenco, da qualidade Média para cima. Os arquivos em `pele/` são gerados por `ferramentas/cabeca/faz.py` a partir das peles e cabelos CC0 do MakeHuman/MPFB, e só são baixados os da cabeça que aparece. O bigode segue o lábio (`andaBigode`, em `js/cena.js`).

Cabeças da turma de perto: `turma/tN-perto.bin` traz a pele em alta e os pelos (barba, bigode, sobrancelha e cabelo), cifrados com a mesma chave das cabeças. `abrePacote` e `presos`, em `js/pele.js`, abrem o pacote e prendem cada fio ao triângulo do rosto de onde ele nasce. Sem o arquivo, a cabeça aparece como antes. O gerador e as fotos não ficam neste repositório.
