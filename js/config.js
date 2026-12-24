// "ID do cliente" OAuth criado no Google Cloud (tipo Aplicativo da Web). Não é segredo.
// Enquanto estiver vazio, o botão de login com Google fica escondido.
window.TELEPATIA_CONFIG = {
  googleClientId: '',
  // O servidor único do Brains e as chamadas que existem nele. Quem abre o site entra neste servidor.
  server: 'brains-principal',
  calls: [
    { id: 'geral', name: 'Geral' },
    { id: 'jogos', name: 'Jogos' },
    { id: 'filmes', name: 'Filmes' },
  ],
};
