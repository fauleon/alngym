# Plano de QA e ordem de implementação

## Massa de teste

Criar três contas fictícias de aluno, dois profissionais com vínculos diferentes e um administrador sem vínculo clínico. A primeira conta tem somente bicicleta confirmada. A segunda tem liberação vigente também para o supino apoiado. A terceira possui uma restrição de joelho e um plano anterior que permitia a flexora. Incluir vídeos com e sem rede, uma autorização vencida e duas abas abertas na mesma sessão.

## Cenários de aceite

| ID | Cenário | Resultado observável |
|---|---|---|
| A01 | Novo cadastro, confirmação, login e recuperação | Retoma a agenda correta; token de recuperação reutilizado é rejeitado |
| A02 | Aluno A ou profissional sem vínculo solicita a ficha de B | Nenhum dado de B é revelado. Interface não concede acesso após trocar de conta |
| A03 | Segunda em São Paulo e terça em UTC no mesmo instante | “Hoje” aponta para segunda do fuso configurado; sete dias consecutivos e sem duplicação |
| A04 | Alternar segunda, terça e sexta | Bicicleta na segunda; peito/tríceps na terça; costas/bíceps na sexta; prévia não consome treinos |
| A05 | Abrir o mesmo supino nas contas 1 e 2 | Amarelo para uma, verde para outra; motivos coerentes em semana, detalhe e início |
| A06 | Tocar esteira suspensa ou tentar iniciá-la a partir de favorito antigo | Vermelho com motivo; servidor recusa o início mesmo se o cliente antigo mostrar botão |
| A07 | Reduzir peso em variante não liberada | Cor permanece amarela ou vermelha conforme regra vigente |
| A08 | Começar bicicleta por 5 min e depois registrar 15 min | Histórico de 20 min; repetição da requisição não duplica minutos |
| A09 | Fazer 7 repetições de uma meta de 10 e interromper | Preserva 7 e motivo opcional; sessão parcial não se torna completa |
| A10 | Nova restrição é publicada no meio da sessão | Próxima ação de execução bloqueada, séries passadas preservadas, mensagem clara |
| A11 | Perda de rede no descanso, retomada e reenvio do registro | Nenhuma série duplicada; novas ações exigem revalidação; timer não reinicia arbitrariamente |
| A12 | Registrar sintoma de alerta e tentar retomar por outro dispositivo | Pausa global persiste, instrução urgente visível e nenhum CTA de início |
| A13 | Profissionais editam a mesma versão | Segundo envio recebe conflito e resumo da alteração; não sobrescreve a primeira decisão |
| A14 | Trocar de equipamento ou faltar retorno no dia seguinte | Não herda liberação nem sugere terceira série sem os critérios completos |
| A15 | Usar VoiceOver, texto ampliado, teclado e modo monocromático | Ordem de foco útil; estado compreensível por ícone e palavra; nenhum botão sobreposto |
| A16 | Vídeo falha ou aluno usa rede móvel lenta | Imagem e texto de execução acessíveis; leitura da ficha independe do player |
| A17 | Revogar profissional ou sair de computador compartilhado | Novas leituras negadas e nenhum dado do aluno no cache de páginas privadas |
| A18 | Alterar o treino de terça para segunda com vigência futura | Prévia atualizada, histórico antigo intacto e motivos das cores recalculados |
| A19 | Importar “verde se liberado” e publicar plano sem restrições confirmadas | Condição permanece pendente; nenhum item ganha verde por importação |
| A20 | Duas sessões elegíveis para progressão | Gera uma sugestão para revisão, sem alterar automaticamente a dose publicada |

## Ordem de construção e responsáveis

| Marco | Donos | Saída demonstrável |
|---|---|---|
| 1. Domínio e conteúdo | Produto + revisão clínica + UX | Dicionário de cores, agenda, protótipo navegável e roteiro de mídia aprovados em caso fictício |
| 2. Conta e dados | Back-end + segurança + DBA | Login, recuperação, isolamento entre contas, migração e trilha de decisões testados |
| 3. Primeira sessão ponta a ponta | Front-end + back-end + UX | Login → terça → supino com imagem → registro parcial → histórico; mesma variante amarela em outra conta |
| 4. Semana, equipe e alertas | Full-stack + equipe clínica + QA | Semana completa, publicação versionada, revisão e cenários de pausa aprovados |
| 5. Piloto | QA + SRE + produto | Testes em iPhone/Android, restauração de backup ensaiada, fontes e licenças revisadas, responsáveis por incidentes definidos |

**Critério de lançamento:** demonstrar os cenários acima com dados sintéticos, revisar a redação clínica com o responsável e confirmar que nenhuma falha crítica de acesso, atribuição de cor ou pausa permanece aberta. O relatório final identifica versão testada, dispositivos reais, evidência e pendências aceitas.

## Regressões obrigatórias da semana distribuída

| ID | Cenário | Esperado |
|---|---|---|
| A21 | Bicicleta diária e força em apenas duas datas | Sete cartões com bicicleta; todos iniciáveis se não houver pausa ou restrição aplicável |
| A22 | Dia com um verde, um amarelo pendente e um vermelho | Inicia o verde. Mantém os outros dois identificados e indisponíveis individualmente |
| A23 | Único item amarelo por cuidado de execução já autorizado | Após registrar o ajuste, inicia com as condições visíveis; cor continua amarela |
| A24 | Orientação relatada cobre categoria com limites no modo pessoal | Variante dentro do escopo é praticável. Variante pesada, fora do escopo ou proibida continua impedida |
| A25 | Orientação menciona apenas “alguns exercícios”, sem identificá-los | Não liberar força em massa; bicicleta previamente liberada continua disponível |
| A26 | Plano legado e migração repetida duas vezes | Sem cartões duplicados, sem reescrita do passado, sem reativar suspensão |
| A27 | Distribuir blocos de força pelos dias autorizados | Mesmas séries semanais; não duplicar o aquecimento e não inferir frequência de força pela bicicleta diária |
