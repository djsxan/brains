// "ID do cliente" OAuth criado no Google Cloud (tipo Aplicativo da Web). Não é segredo.
// Enquanto estiver vazio, o botão de login com Google fica escondido.
window.TELEPATIA_CONFIG = {
  googleClientId: '',
  // O Brains tem uma chamada só: quem entra vai direto para a prateleira.
  server: 'brains-principal',
  calls: [
    { id: 'geral', name: 'Brains' },
  ],
};
