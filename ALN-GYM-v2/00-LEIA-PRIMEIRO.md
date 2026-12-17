# ALN GYM · especificação de implementação v2

## O que Auleon deve conseguir fazer na academia

Na tela Hoje, ver bicicleta e ficha de força, abrir a demonstração da máquina, mudar um exercício, iniciar, marcar cada série e ouvir o aviso de descanso. Na tela Semana, editar qualquer um dos sete dias ou montar um treino do zero. Tudo isso funciona com conta pessoal, inclusive sem treinador vinculado, relógio, GPS ou internet após o primeiro carregamento.

Esta versão substitui a agenda de duas sessões, a exigência de publicação profissional para editar a própria ficha e qualquer filtro que esconda exercícios com cautela. A autorização relatada para superiores, inferiores e bicicleta pertence a este perfil. Em cadastros de outras pessoas, oferecer a configuração de uma ficha própria.

| Documento | Quem usa | Entrega |
|---|---|---|
| 01-TREINO-SEMANAL.md | Aluno e equipe de treinamento | Sete fichas, dose inicial, execução e adaptação |
| 02-EVIDENCIA-BRASILEIRA.md | Responsável pelo conteúdo | Fontes, população estudada, alcance das conclusões |
| 03-EDITOR-E-EXPERIENCIA.md | Produto, design e mobile | Edição como titular, cores e fluxo diário |
| 04-AMAZFIT-GPS-E-CONTADORES.md | iOS e integração | Conexão, eventos, relógio, rota e intervalos |
| 05-DADOS-API-E-MIGRACAO.md | Backend e mobile | Contratos, sincronização, migração com histórico |
| 06-QA-E-ENTREGA.md | QA e responsável pela versão | Casos de teste com resultados observáveis |

**Ordem de entrega.** Primeiro liberar o editor e migrar contas existentes. Segundo publicar agenda, execução offline e timer no celular. Terceiro integrar o histórico do relógio e GPS externo. Liberar o aviso automático ao vivo por combinação de aparelho e firmware homologada. A implementação do relógio pode seguir em paralelo sem atrasar o editor.

**Critério de aceite do produto.** Entrar com uma cópia da conta antiga, alterar o supino já cadastrado, criar uma ficha de posterior, agendá-la, fechar e reabrir o app. Conferir que tanto a alteração quanto a nova ficha estão lá e que o histórico anterior continua íntegro.
