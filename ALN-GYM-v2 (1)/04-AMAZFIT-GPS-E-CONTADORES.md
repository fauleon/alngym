# iPhone, Amazfit e descanso entre séries

## Aparelho de Auleon · Amazfit Active 2

A família tem versões Round e Square. Registrar a variante e o firmware em Dispositivos ao testar. Para começar na academia, abrir Treinos no relógio, escolher **Treino de força** e iniciar a sessão. Já nesse modo, o fabricante documenta reconhecimento de 25 tipos de exercício no lançamento. No Round, documenta também contagem de repetições, séries e tempo de descanso. Rosca de bíceps aparece na lista. Flexora sentada, extensora e as isometrias desta ficha exigem oferecer registro manual, inclusive para corrigir contagens.

| Situação | Decisão para o Active 2 |
|---|---|
| Começou a fazer musculação | A primeira versão oferece o atalho “Iniciar força com contador” no iPhone. Medir o descanso no relógio e programar um aviso de 60, 90 ou 120 segundos no ALN GYM são funções distintas. |
| Iniciou Treino de força no pulso | A documentação pública consultada não confirma um evento de início entregue ao ALN GYM no iPhone. Manter o convite automático desativado até demonstrar esse caminho na variante e firmware testados. |
| Acabou e sincronizou o Zepp | Verificar se a sessão apareceu no Saúde, qual tipo foi registrado e quais campos chegaram. Somente importar os campos recebidos. Manter as séries manuais se só chegar um resumo. |
| Começou bicicleta estacionária | Registrar minutos de bike sem solicitar rota. Reservar o GPS para uma sessão ao ar livre quando a pessoa optar por registrá-la. |

**Teste de aceite específico.** Com o iPhone bloqueado, iniciar força no Active 2, realizar uma série reconhecida, marcar manualmente uma série de máquina e finalizar. Na homologação, registrar três horários distintos: início no relógio, eventual evento recebido no celular durante a sessão e chegada do histórico após sincronizar. Se houver apenas histórico, exibir “Sincronizado após o treino” e conservar o início manual de um toque. Repetir offline e com permissão do Saúde revogada.

[Active 2 Round — recursos de musculação](https://us.amazfit.com/products/active-2-round) · [Active 2 Square — modos e exercícios reconhecidos](https://us.amazfit.com/products/active-2-square) · [HealthKit — observação de amostras salvas](https://developer.apple.com/documentation/healthkit/hkobserverquery)

## Configuração uma vez

Perfil → Dispositivos → Amazfit. Mostrar modelo, firmware, versão do Zepp e iOS quando conhecidos. Parear o relógio no app oficial Zepp. Oferecer instrução para habilitar o compartilhamento compatível com Saúde da Apple. No ALN GYM, solicitar leitura de treinos e, separadamente, frequência cardíaca se desejada. O app pessoal usa sua própria sessão de login. Nunca solicitar a senha do Zepp. Exibir última sincronização bem-sucedida e origem dos registros. Reusar a autorização a cada abertura. Prazo e disponibilidade de sincronização dependem das plataformas.

| Capacidade | Implementação | Experiência |
|---|---|---|
| Histórico automático | Módulo nativo HealthKit. Observar treinos salvos, buscar alterações com consulta ancorada, persistir âncora após transação e processar exclusões. Habilitar entrega em segundo plano onde disponível e reconciliar ao abrir. | “Treino recebido do Saúde” com hora original. Vincular a sessão manual correspondente após reconciliação. |
| Aviso ao vivo | Somente com fonte homologada que entregue ao ALN GYM o início **e o tipo força** antes do fim. Investigar extensão Zepp OS em aparelho compatível, instalação no relógio, suporte ao modo força, transporte autenticado, latência e app iOS bloqueado. | “Treino de força detectado. Usar contadores?” → “Usar”, “Agora não”. Um aviso por sessão. Resposta negativa silencia apenas aquela sessão. |
| Sem canal ao vivo | Mesmo que o relógio reconheça movimentos na própria tela, validar se expõe o evento. Se só houver importação posterior ou modelo desconhecido, disponibilizar início instantâneo no iPhone. | Hoje → “Iniciar força com contador”. Manter timer completo. Nunca disparar convite ao receber histórico atrasado. |
| GPS | Preferência “Registrar rota em atividade externa”. No início de sessão externa compatível, iniciar Core Location após autorização do sistema; mostrar precisão/status e parar ao encerrar. Para rota do relógio, importar apenas se efetivamente exposta e permitida. | Bike estacionária e força funcionam com GPS desligado. Consentimento negado, precisão reduzida ou perda de sinal permitem continuar. Preferir uma única rota quando houver duas fontes. |

**O que precisa ser demonstrado para prometer detecção.** Capturar um evento real com identificador, origem, tipo, horário de início e estado ativo. Distinguir atividade reconhecida automaticamente pelo firmware da iniciada manualmente no relógio. Testar ambas. Para o convite ao vivo, aceitar evento de início recente (janela sugerida de 90 s) da conta pareada, ignorar retroativos, duplicados e sessões já finalizadas. Validar o percurso relógio → Zepp → canal disponível → iPhone em primeiro e segundo plano. Um evento apenas no pulso habilita somente a função no pulso. Para app fechado à força, registrar o comportamento observado. Frequência cardíaca, passos, proximidade da academia e GPS sozinhos não identificam musculação. O sistema não deve acordar o GPS continuamente para inferi-la.

**Fontes oficiais.** A Zepp documenta o compartilhamento com Apple Health para aparelhos específicos e descreve a instalação de extensões de treino em dispositivos compatíveis. A Apple documenta que a consulta de observação responde a amostras salvas ou removidas. Essa diferença determina se a tela pode dizer “detectado agora” ou “importado”. [Amazfit e Apple Health](https://support.amazfit.com/en/amazfit_bip_u/docs/ZriUdEHU3obbQlxdR08cQflLnMe) · [Extensões Zepp OS](https://docs.zepp.com/docs/guides/workout-extension/intro/) · [HKObserverQuery](https://developer.apple.com/documentation/healthkit/hkobserverquery) · [Core Location](https://developer.apple.com/documentation/corelocation)

## Máquina de estados do contador

1. **Pronto**. Carregar exercício, série atual e intervalo escolhido na ficha. Aceitar presets de **60, 90 e 120 segundos** ou valor personalizado.
2. **Série em andamento**. “Concluir série” grava reps/peso e identificador único localmente. Se houver série seguinte, inicia o descanso e agenda notificação local autorizada. A última série oferece próximo exercício ou encerrar. Aceitar descanso entre exercícios por escolha.
3. **Descansando**. Mostrar restante, próxima série, “+15 s”, “Pausar” e “Pular descanso”. Persistir instante final e identificador do alerta. Pausar guarda saldo e cancela alerta; retomar calcula novo final. Alterar prazo substitui a notificação anterior.
4. **Tempo encerrado**. Vibração/som conforme permissão, silencioso e foco do sistema. Exibir “Pronto para a próxima série”. O próximo toque inicia a série. O fim do tempo nunca conclui uma repetição.
5. **Retomada**. Ao bloquear, trocar de tela ou reiniciar o processo, recomputar saldo pelo prazo persistido, sem depender de um intervalo JavaScript rodando em segundo plano. Sem permissão de notificações, mostrar estado correto no retorno. Desfazer a última série reverte o registro e cancela seu timer. Encerrar cancela qualquer alerta pendente.

**Dois dispositivos.** Usar um identificador de sessão, um de série e um contador de versão. O dispositivo que iniciou o timer é dono do alerta por padrão. Se transferir controle, cancelar alerta anterior quando alcançável e indicar eventual desconexão. Sem suporte no pulso, o iPhone segue como controlador. Registrar séries por toque. Contagem automática de repetições só deve aparecer caso o modelo forneça dados confiáveis e editáveis.

**Arquitetura mínima.** A interface web atual pode continuar para cadastro e gestão. A experiência iOS precisa de app com módulos nativos HealthKit, Core Location e notificações (Swift ou bridge nativa). Uma PWA isolada entrega editor e timer em primeiro plano; a homologação de histórico, GPS em segundo plano e alertas deve ser feita no app nativo e em iPhone físico. [Consultas em segundo plano](https://developer.apple.com/documentation/healthkit/executing-observer-queries) · [Notificações locais](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app)
