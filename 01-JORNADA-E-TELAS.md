# Jornada e telas

## Caminho principal

| Rota | O que o aluno vê | Ação principal |
|---|---|---|
| /entrar | E-mail, senha, mostrar senha, recuperar acesso, criar conta | Entrar |
| /inicio | Dia e data locais, foco muscular e faixa com seg–dom. Hoje aparece selecionado | Abrir o próximo exercício liberado |
| /semana | Sete dias com nomes de exercícios em cada dia, inclusive dias de bicicleta | Escolher o dia e expandir os cartões |
| /exercicios/:variante | Equipamento, status individual, motivo, imagens, ajuste, movimento, séries e descanso | Iniciar, ver cautela ou ler restrição |
| /sessao/:id | Exercício atual, série, registro de repetições/carga, descanso e botão persistente de parar | Registrar série ou interromper |
| /historico | Sessões realizadas, interrompidas e resposta no dia seguinte | Ver detalhes ou adicionar retorno |
| /perfil | Conta, fuso, privacidade, equipe vinculada e sessões de acesso | Gerenciar conta e acesso |

## A tela que o time deve prototipar primeiro

**Terça-feira · Peito e tríceps**  
Semana: Seg 14 · **Ter 15** · Qua 16 · Qui 17 · Sex 18 · Sáb 19 · Dom 20. Exemplo fictício de dezembro de 2026, com supino confirmado apenas para demonstrar a interface.

| Ordem | Cartão visível | Conteúdo na primeira tela | Botão |
|---|---|---|---|
| 1 | ✓ Verde · Bicicleta ergométrica | Foto lateral da bicicleta. 5 min de aquecimento contam nos 20–30 min do dia | Iniciar bicicleta |
| 2 | ✓ Verde · Supino sentado com encosto | Fotos de início e fim. 2 × 10–12 · 90–120 s. Motivo: versão apoiada incluída no plano individual fictício | Ver execução |
| 3 | ! Amarelo · Tríceps na máquina | Miniatura real, alça e apoio dos braços destacados. Falta confirmar a variante disponível nesta academia | Ver o ajuste pendente |
| 4 | ✓ Verde · Panturrilha sentada | Sem carga extra; 2 × 10–12. Autorizada neste exemplo fictício | Ver execução |
| 5 | ! Amarelo · Quadríceps com perna apoiada | Confirmar posição do joelho; dose proposta, ainda inativa | Ver motivo |
| — | ⊘ Vermelho · Esteira | Fora do treino atual, inclusive para caminhada. A bicicleta é a opção prevista neste plano | Ver restrição |

Em uma tela de 390 px, as primeiras linhas aparecem imediatamente e as demais ficam na sequência de rolagem. Abaixo dos exercícios previstos, mostrar a seção **“Fora do treino de hoje”** com uma prévia dos itens suspensos. Não misturar exercícios suspensos com séries a cumprir, nem esconder a existência deles em um filtro.

## Uma sessão completa

1. **Abrir o dia.** Mostrar os exercícios pelo nome e o motivo da cor. Se o aluno tocou em sexta durante a terça, exibir “Prévia de sexta-feira”. O treino de hoje continua no lugar.
2. **Checar como está.** Perguntar se lombar, cervical ou joelho estão no padrão habitual, piores ou com sintomas novos, conforme o perfil. “Sem resposta” é diferente de “sem sintomas”. Aplicar as regras do documento 02.
3. **Reconhecer o aparelho.** Primeira foto em três quartos mostra o equipamento inteiro. O segundo quadro destaca a regulagem. Disponibilizar fotos mesmo quando o vídeo não carregar.
4. **Executar.** Exibir “Série 1 de 2 · objetivo de 10–12”. Permitir registrar 7 repetições, reduzir carga ou interromper sem marcar como falha. A meta registra a intenção; o histórico guarda o realizado.
5. **Descansar.** Timer baseado em horário de término, com pausar/pular e sinal visual. Recuperar o tempo ao voltar da tela bloqueada. Nenhuma série se conclui sozinha.
6. **Encerrar.** Mostrar minutos reais, séries concluídas e observação opcional. Oferecer lembrete discreto para o dia seguinte e mostrar o retorno pendente na tela inicial se notificações estiverem desligadas.

## Estados que precisam de desenho

- Sem plano: “Sua ficha ainda não está disponível”. Acesso ao perfil e às orientações já cadastradas.
- Dia com cautelas: sempre mostrar os sete dias e seus itens. Se houver item iniciável, oferecer “Iniciar itens disponíveis”. Quando faltar um ajuste objetivo de um exercício já abrangido pela orientação, permitir registrar o ajuste no cartão. Se todos estiverem suspensos ou pendentes de orientação, abrir a ficha normalmente e explicar cada pendência.
- Máquina ocupada ou diferente: “Ver alternativas do meu plano”. Permitir variantes cobertas pelo escopo registrado e compatíveis com seus limites. Uma alternativa fora desse escopo fica pendente.
- Mudança do plano com a tela aberta: informar a alteração, preservar registros anteriores e reavaliar as ações.
- Vídeo indisponível, sem conexão, sessão expirada, senha inválida, data sem treino e histórico vazio têm ações de recuperação específicas.

No perfil pessoal, “Registrar orientação recebida” pede atividade ou grupo autorizado, condições e exceções. Mostrar “Orientação relatada por você”. Se a orientação foi só para alguns exercícios, registrar quais foram reconhecidos. O botão “Entendi” apenas fecha a mensagem e nunca cria autorização.
