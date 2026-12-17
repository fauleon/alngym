# Roteiro de aceite em homologação

Executar com conta pessoal comum e massa sintética. Guardar versão da build, dispositivo e resultado por caso. Os cenários abaixo são testes para a equipe aplicar ao produto.

| Caso | Procedimento | Resultado observável |
|---|---|---|
| Conta antiga | Abrir terça, editar supino, salvar intervalo de 120 s e reiniciar. | Novo valor persiste; histórico concluído mantém o antigo. Sem pedir profissional. |
| Sete dias | Criar conta com modelo Auleon; percorrer segunda até domingo. Repetir numa conta migrada padrão. | Cada dia contém bicicleta 20–30 min e dois exercícios de fortalecimento com dose e descanso. Terça abre peito e tríceps. |
| Criar e mover | Criar “Posterior curto”, incluir exercício pessoal e flexora, inverter ordem, mudar foco, duplicar e agendar quinta. | Original continua editável. Duplicata tem novo id; alteração local não muda catálogo global. |
| Restrições | Na mesma ficha incluir bicicleta, supino com ajuste e corrida suspensa. | Editar sempre disponível. Iniciar bicicleta e supino com instrução de ajuste funciona. Corrida mostra motivo e ação de substituição. |
| Escopo | Editar só uma terça; depois mudar todas as terças futuras. | Datas-alvo corretas no fuso de São Paulo. Nenhuma sessão passada muda. |
| Migração repetida | Rodar migração duas vezes, inclusive com duas abas e plano personalizado. | Mesma contagem de fichas herdadas; sem bicicleta duplicada; alterações pessoais preservadas. |
| Concorrência e acesso | Dois dispositivos editam a mesma revisão. Outra conta tenta abrir ficha por id. | Conflito recuperável com rascunho preservado. Outra conta não lê nem grava. |
| Sem rede | No meio da série desligar rede, concluir, descansar, encerrar e reconectar. | Fila sincroniza uma vez; totais e intervalos se mantêm. |
| Timer no iPhone | Para cada preset 60/90/120 s, bloquear a tela, reabrir após o prazo, testar +15 s, pausar, desfazer e pular. | Restante corresponde ao prazo, alerta único se permitido e cancelamento efetivo. Sem repetição fantasma. |
| Relógio compatível | Em aparelho físico, testar início manual no pulso e reconhecimento espontâneo, celular aberto e bloqueado. Registrar latência em cada condição. | Só declarar cada capacidade após evento real correspondente. Um convite por treino; “Agora não” silencia aquela sessão. |
| Histórico tardio | Treinar no iPhone; sincronizar Zepp depois. Desconectar e reconectar. | Propor vínculo quando ambíguo. Uma sessão contabilizada após vínculo, séries preservadas, sem convite tardio. |
| GPS e permissões | Recusar GPS e Saúde durante força; permitir rota em sessão externa de teste e encerrá-la. | Força, editor e cronômetro disponíveis. Captura de rota apenas durante atividade externa autorizada; encerrar interrompe captura. |
| Acessibilidade e sintomas | Navegar com VoiceOver, fonte ampliada e sem distinguir cores; registrar piora e encerrar parcial. | Nome, estado e motivo lidos; pausa e saída acessíveis; próxima edição continua disponível. |

**Aceite mínimo da integração.** Registrar modelo, firmware, Zepp, iOS, presença ou ausência de treino no Saúde, classificação de força, evento ao vivo, importação duplicada e rota. Vídeo do relógio e tela do iPhone com horário visível. Publicar os estados “ao vivo”, “histórico” ou “somente celular” por função testada. Operações de saúde e GPS exigem aparelho físico.
